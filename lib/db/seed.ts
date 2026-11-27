import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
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

const pool = new Pool({ connectionString: url, max: 1 });
const db = drizzle({ client: pool });

const stepRows = COMBOS.flatMap((combo) =>
  combo.steps.flatMap((step, position) => toComboStepRow(combo.id, position, step)),
);

// package.json is CJS, so no top-level await. One transaction: a failed seed never leaves the
// tables half-wiped.
async function main() {
  await db.transaction(async (tx) => {
    await tx.delete(comboSteps);
    await tx.delete(combos);
    await tx.delete(traces);
    await tx.delete(ledgerEntries);
    await tx.delete(publisherNodes);
    await tx.delete(pops);
    await tx.delete(statusRegions);
    await tx.delete(policyRows);
    await tx.delete(apiKeys);
    await tx.delete(models);
    await tx.delete(providers);

    await tx.insert(providers).values(PROVIDERS.map(toProviderRow));
    await tx.insert(models).values(MODELS.map(toModelRow));
    await tx.insert(combos).values(COMBOS.map(toComboRow));
    // drizzle rejects .values([]); skip the insert entirely when no combo has steps.
    if (stepRows.length) await tx.insert(comboSteps).values(stepRows);
    await tx.insert(traces).values(TRACES.map(toTraceRow));
    await tx.insert(ledgerEntries).values(LEDGER.map(toLedgerRow));
    await tx.insert(publisherNodes).values(NODES.map(toNodeRow));
    await tx.insert(pops).values(POPS.map(toPopRow));
    await tx.insert(statusRegions).values(STATUS_REGIONS.map(toStatusRegionRow));
    await tx.insert(policyRows).values(POLICY_ROWS.map(toPolicyRow));
    await tx.insert(apiKeys).values(KEY_ROWS.map(toKeyRow));
  });

  console.log(
    `seeded ${PROVIDERS.length} providers, ${MODELS.length} models, ${COMBOS.length} combos, ` +
      `${stepRows.length} steps, ${TRACES.length} traces, ${LEDGER.length} ledger entries, ` +
      `${NODES.length} nodes, ${POPS.length} pops, ${STATUS_REGIONS.length} regions, ` +
      `${POLICY_ROWS.length} policies, ${KEY_ROWS.length} keys`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
