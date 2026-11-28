import { createHash } from "node:crypto";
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
import { hashPassword } from "../auth";
import {
  apiKeys,
  comboSteps,
  consoleUsers,
  combos,
  gatewayAccounts,
  gatewayProviderModels,
  gatewayProviders,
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

/** The demo secret for a seeded key. Public by design: this is a concept app, not a service. */
export const demoSecret = (keyId: string) => `sk-cg-demo-${keyId.replace(/_/g, "-")}`;

const stepRows = COMBOS.flatMap((combo) =>
  combo.steps.flatMap((step, position) => toComboStepRow(combo.id, position, step)),
);

// Ids match lib/providers/registry.ts; baseUrl "" falls back to the adapter's <PREFIX>_BASE_URL.
const GATEWAY_PROVIDER_ROWS: (typeof gatewayProviders.$inferInsert)[] = [
  { id: "codebuddy", label: "CodeBuddy", protocol: "openai" },
  { id: "codebuddy-cn", label: "CodeBuddy CN", protocol: "openai" },
  { id: "deepaicode", label: "DeepAICode", protocol: "openai" },
  { id: "cline", label: "Cline", protocol: "openai" },
  { id: "codex", label: "Codex", protocol: "responses" },
  { id: "claude", label: "Claude", protocol: "anthropic" },
].map((p) => ({ ...p, baseUrl: "", enabled: true, askPct: 88, maxConcurrent: 4 }));

const GATEWAY_ACCOUNT_ROWS: (typeof gatewayAccounts.$inferInsert)[] = [
  {
    id: "codex-oauth-1",
    providerId: "codex",
    label: "[OC] OAuth",
    credential: "demo-access-token-1",
    refreshToken: null,
    expiresAt: null,
    status: "enabled",
    plan: "Plus",
    usageNote: "Session (5h) 98% left",
    earningsMicros: 13300,
    lastChecked: "synced 1m ago",
    createdAt: "2026-11-20",
  },
  {
    id: "codex-oauth-2",
    providerId: "codex",
    label: "Backup OAuth",
    credential: "demo-access-token-2",
    refreshToken: null,
    expiresAt: null,
    status: "enabled",
    plan: "Plus",
    usageNote: "Session (5h) 98% left",
    earningsMicros: 342700,
    lastChecked: "synced 1m ago",
    createdAt: "2026-11-20",
  },
];

const GATEWAY_MODEL_ROWS: (typeof gatewayProviderModels.$inferInsert)[] = [
  {
    providerId: "codex",
    modelId: "gpt-5.6-luna",
    marketInMicros: 36,
    marketOutMicros: 205,
    earningsMicros: 352000,
    requests: 3813,
    tokens: 236000000,
    cachedTokens: 172000000,
  },
  {
    providerId: "codex",
    modelId: "gpt-5.6-sol",
    marketInMicros: 2101,
    marketOutMicros: 13104,
    earningsMicros: 1039200,
    requests: 561,
    tokens: 4500000,
    cachedTokens: 1800000,
  },
  {
    providerId: "codex",
    modelId: "gpt-6-astra",
    marketInMicros: 9968,
    marketOutMicros: 30583,
    earningsMicros: 1477400,
    requests: 467,
    tokens: 7800000,
    cachedTokens: 6800000,
  },
].map((m) => ({ ...m, serving: true, askPct: 88 }));

// package.json is CJS, so no top-level await. One transaction: a failed seed never leaves the
// tables half-wiped.
async function main() {
  await db.transaction(async (tx) => {
    await tx.delete(gatewayProviderModels);
    await tx.delete(gatewayAccounts);
    await tx.delete(gatewayProviders);
    await tx.delete(comboSteps);
    await tx.delete(combos);
    await tx.delete(traces);
    await tx.delete(ledgerEntries);
    await tx.delete(publisherNodes);
    await tx.delete(pops);
    await tx.delete(statusRegions);
    await tx.delete(policyRows);
    await tx.delete(apiKeys);
    await tx.delete(consoleUsers);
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
    // Demo keys get a documented secret so the curl examples work; the secret is derived, not
    // stored, and verification is a hash comparison like any other key.
    await tx.insert(apiKeys).values(
      KEY_ROWS.map((key) => ({
        ...toKeyRow(key),
        keyHash: createHash("sha256").update(demoSecret(key.id)).digest("hex"),
      })),
    );
    // The console is login-gated; this is the documented demo account.
    await tx.insert(consoleUsers).values({
      id: "usr_demo",
      email: "demo@cortexgate.ai",
      passwordHash: hashPassword("cortexgate-demo"),
      createdAt: "2026-11-20",
      lastLoginAt: null,
    });
    await tx.insert(gatewayProviders).values(GATEWAY_PROVIDER_ROWS);
    await tx.insert(gatewayAccounts).values(GATEWAY_ACCOUNT_ROWS);
    await tx.insert(gatewayProviderModels).values(GATEWAY_MODEL_ROWS);
  });

  console.log(
    `seeded ${PROVIDERS.length} providers, ${MODELS.length} models, ${COMBOS.length} combos, ` +
      `${stepRows.length} steps, ${TRACES.length} traces, ${LEDGER.length} ledger entries, ` +
      `${NODES.length} nodes, ${POPS.length} pops, ${STATUS_REGIONS.length} regions, ` +
      `${POLICY_ROWS.length} policies, ${KEY_ROWS.length} keys, ` +
      `${GATEWAY_PROVIDER_ROWS.length} gateway providers, ${GATEWAY_ACCOUNT_ROWS.length} accounts, ` +
      `${GATEWAY_MODEL_ROWS.length} gateway models, 1 console user`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
