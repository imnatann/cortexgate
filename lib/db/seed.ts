import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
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
} from "../data";
import {
  toComboRow,
  toComboStepRow,
  toKeyRow,
  toLedgerRow,
  toModelRow,
  toNodeRow,
  toPolicyRow,
  toPopRow,
  toProviderRow,
  toStatusRegionRow,
  toTraceRow,
} from "./map";
import {
  apiKeys,
  comboSteps,
  combos,
  ledgerEntries,
  models,
  policyRows,
  pops,
  providers,
  publisherNodes,
  statusRegions,
  traces,
} from "./schema";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const db = drizzle({ client: neon(url) });

const stepRows = COMBOS.flatMap((combo) =>
  combo.steps.flatMap((step, position) => toComboStepRow(combo.id, position, step)),
);

// package.json is CJS, so no top-level await. One batch = one neon-http transaction, so a failure
// never leaves the orderbook half-wiped; neon-http has no interactive transaction.
async function main() {
  await db.batch([
    db.delete(comboSteps),
    db.delete(combos),
    db.delete(traces),
    db.delete(ledgerEntries),
    db.delete(publisherNodes),
    db.delete(pops),
    db.delete(statusRegions),
    db.delete(policyRows),
    db.delete(apiKeys),
    db.delete(models),
    db.delete(providers),
    db.insert(providers).values(PROVIDERS.map(toProviderRow)),
    db.insert(models).values(MODELS.map(toModelRow)),
    db.insert(combos).values(COMBOS.map(toComboRow)),
    // drizzle rejects .values([]); skip the insert entirely when no combo has steps.
    ...(stepRows.length ? [db.insert(comboSteps).values(stepRows)] : []),
    db.insert(traces).values(TRACES.map(toTraceRow)),
    db.insert(ledgerEntries).values(LEDGER.map(toLedgerRow)),
    db.insert(publisherNodes).values(NODES.map(toNodeRow)),
    db.insert(pops).values(POPS.map(toPopRow)),
    db.insert(statusRegions).values(STATUS_REGIONS.map(toStatusRegionRow)),
    db.insert(policyRows).values(POLICY_ROWS.map(toPolicyRow)),
    db.insert(apiKeys).values(KEY_ROWS.map(toKeyRow)),
  ]);

  console.log(
    `seeded ${PROVIDERS.length} providers, ${MODELS.length} models, ${COMBOS.length} combos, ` +
      `${stepRows.length} steps, ${TRACES.length} traces, ${LEDGER.length} ledger entries, ` +
      `${NODES.length} nodes, ${POPS.length} pops, ${STATUS_REGIONS.length} regions, ` +
      `${POLICY_ROWS.length} policies, ${KEY_ROWS.length} keys`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
