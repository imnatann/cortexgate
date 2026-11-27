import { asc, desc } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cache } from "react";
import {
  COMBOS,
  KEY_ROWS,
  LEDGER,
  MODELS,
  NODES,
  POLICY_ROWS,
  POPS,
  PROVIDERS,
  STATUS_REGIONS,
  TRACES,
  type ApiKeyRow,
  type Combo,
  type ComboStep,
  type LedgerRow,
  type Model,
  type PolicyRow,
  type Pop,
  type Provider,
  type PublisherNode,
  type StatusRegion,
  type Trace,
} from "@/lib/data";
import {
  toCombo,
  toComboStep,
  toKey,
  toLedger,
  toModel,
  toNode,
  toPolicy,
  toPop,
  toProvider,
  toStatusRegion,
  toTrace,
} from "./map";
import * as schema from "./schema";

export interface Orderbook {
  models: Model[];
  providers: Provider[];
  source: "database" | "fixtures";
}

export interface ConsoleData extends Orderbook {
  combos: Combo[];
  traces: Trace[];
  ledger: LedgerRow[];
  nodes: PublisherNode[];
  pops: Pop[];
  statusRegions: StatusRegion[];
  policyRows: PolicyRow[];
  apiKeys: ApiKeyRow[];
}

type Db = NodePgDatabase<typeof schema>;

// undefined = not yet resolved, null = no DATABASE_URL. Nothing connects until a query runs.
let client: Db | null | undefined;

export function getDb(): Db | null {
  if (client !== undefined) return client;
  const url = process.env.DATABASE_URL;
  client = url ? drizzle({ client: new Pool({ connectionString: url, max: 4 }), schema }) : null;
  return client;
}

const FIXTURES: ConsoleData = {
  models: MODELS,
  providers: PROVIDERS,
  combos: COMBOS,
  traces: TRACES,
  ledger: LEDGER,
  nodes: NODES,
  pops: POPS,
  statusRegions: STATUS_REGIONS,
  policyRows: POLICY_ROWS,
  apiKeys: KEY_ROWS,
  source: "fixtures",
};

/**
 * Every table the console renders, in one round trip set. Cached per request so a page and its
 * children share a single load. Without `DATABASE_URL` the fixtures are returned as-is; a
 * configured-but-unreachable database throws rather than silently serving stale fixtures.
 */
export const getConsoleData = cache(async (): Promise<ConsoleData> => {
  const db = getDb();
  if (!db) return FIXTURES;

  const [modelRows, providerRows, comboRows, stepRows, traceRows, ledgerRows, nodeRows, popRows, regionRows, policyResult, keyRows] =
    await Promise.all([
      db.select().from(schema.models).orderBy(asc(schema.models.poolInMicros)),
      db.select().from(schema.providers).orderBy(asc(schema.providers.id)),
      db.select().from(schema.combos).orderBy(asc(schema.combos.id)),
      db
        .select()
        .from(schema.comboSteps)
        .orderBy(asc(schema.comboSteps.comboId), asc(schema.comboSteps.position)),
      db.select().from(schema.traces).orderBy(desc(schema.traces.time)),
      db.select().from(schema.ledgerEntries).orderBy(desc(schema.ledgerEntries.date)),
      db.select().from(schema.publisherNodes).orderBy(asc(schema.publisherNodes.id)),
      db.select().from(schema.pops).orderBy(asc(schema.pops.code)),
      db.select().from(schema.statusRegions).orderBy(asc(schema.statusRegions.pop)),
      db.select().from(schema.policyRows).orderBy(asc(schema.policyRows.id)),
      db.select().from(schema.apiKeys).orderBy(asc(schema.apiKeys.id)),
    ]);

  const stepsByCombo = new Map<string, ComboStep[]>();
  for (const row of stepRows) {
    const steps = stepsByCombo.get(row.comboId) ?? [];
    steps.push(toComboStep(row));
    stepsByCombo.set(row.comboId, steps);
  }

  return {
    models: modelRows.map(toModel),
    providers: providerRows.map(toProvider),
    combos: comboRows.map((row) => toCombo(row, stepsByCombo.get(row.id) ?? [])),
    traces: traceRows.map(toTrace),
    ledger: ledgerRows.map(toLedger),
    nodes: nodeRows.map(toNode),
    pops: popRows.map(toPop),
    statusRegions: regionRows.map(toStatusRegion),
    policyRows: policyResult.map(toPolicy),
    apiKeys: keyRows.map(toKey),
    source: "database",
  };
});

export async function getOrderbook(): Promise<Orderbook> {
  const { models, providers, source } = await getConsoleData();
  return { models, providers, source };
}
