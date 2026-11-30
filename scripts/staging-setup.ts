import { createHash } from "node:crypto";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { hashPassword } from "../lib/auth";
import { seal } from "../lib/crypto";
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
} from "../lib/data";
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
} from "../lib/db/map";
import {
  apiKeys,
  auditLogs,
  comboSteps,
  combos,
  consoleUsers,
  egressIps,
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
  ticketMessages,
  tickets,
  traces,
} from "../lib/db/schema";
import { assertDatabaseMatchesEnv, getRuntimeEnv, STAGING_KEY_PREFIX } from "../lib/env";

const STAGING_ENV = getRuntimeEnv();
if (STAGING_ENV !== "staging") {
  console.error(
    `BLOCKED: staging-setup must run with CORTEXGATE_ENV=staging (got "${STAGING_ENV}").`,
  );
  process.exit(1);
}

const url = (process.env.DATABASE_URL ?? "").trim();
if (!url) {
  console.error("BLOCKED: DATABASE_URL is not set for staging setup.");
  process.exit(1);
}

const dbVerdict = assertDatabaseMatchesEnv(url, "staging", { requireStagingMarker: true });
if (!dbVerdict.ok) {
  console.error(`BLOCKED: ${dbVerdict.reason}`);
  process.exit(1);
}

const resetRequested = process.argv.includes("--reset");
const pool = new Pool({ connectionString: url, max: 1 });
const db = drizzle({ client: pool });

export function stagingDemoSecret(keyId: string): string {
  return `${STAGING_KEY_PREFIX}demo-${keyId.replace(/_/g, "-")}`;
}

const stepRows = COMBOS.flatMap((combo) =>
  combo.steps.flatMap((step, position) => toComboStepRow(combo.id, position, step)),
);

const STAGING_EGRESS_IP_ROWS: (typeof egressIps.$inferInsert)[] = [
  {
    id: "ip_stg_sgp_01",
    label: "STG SGP Sandbox Proxy 01",
    ipAddress: "198.51.100.111",
    region: "ap-southeast",
    mode: "proxy_url",
    proxyUrlSealed: seal("http://stg01:sandbox@127.0.0.1:8881"),
    maxAccountsGlobal: 10,
    enabled: true,
    healthStatus: "healthy",
    lastLatencyMs: 18,
    lastCheckedAt: "2026-11-30T11:00:00Z",
    notes: "Sanitized staging loopback proxy slot A",
    createdAt: "2026-11-30",
  },
  {
    id: "ip_stg_iad_01",
    label: "STG IAD Sandbox Proxy 01",
    ipAddress: "198.51.100.112",
    region: "us-east",
    mode: "proxy_url",
    proxyUrlSealed: seal("http://stg02:sandbox@127.0.0.1:8882"),
    maxAccountsGlobal: 10,
    enabled: true,
    healthStatus: "healthy",
    lastLatencyMs: 22,
    lastCheckedAt: "2026-11-30T11:00:00Z",
    notes: "Sanitized staging loopback proxy slot B",
    createdAt: "2026-11-30",
  },
];

const STAGING_PROVIDER_ROWS: (typeof gatewayProviders.$inferInsert)[] = [
  { id: "codebuddy", label: "CodeBuddy", protocol: "openai", requireStaticIp: false },
  { id: "codebuddy-cn", label: "CodeBuddy CN", protocol: "openai", requireStaticIp: false },
  { id: "deepaicode", label: "DeepAICode", protocol: "openai", requireStaticIp: false },
  { id: "cline", label: "Cline", protocol: "openai", requireStaticIp: false },
  { id: "codex", label: "Codex", protocol: "responses", requireStaticIp: true },
  { id: "claude", label: "Claude", protocol: "anthropic", requireStaticIp: false },
].map((provider) => ({
  ...provider,
  baseUrl: provider.id === "codex" ? "https://sandbox.codex.staging.local" : "",
  enabled: true,
  askPct: 88,
  maxConcurrent: 4,
  maxAccountsPerIp: 2,
  ipStrategy: "strict_sticky" as const,
}));

const STAGING_ACCOUNT_ROWS: (typeof gatewayAccounts.$inferInsert)[] = [
  {
    id: "stg-codex-sandbox-1",
    providerId: "codex",
    label: "[STG] Sandbox Primary",
    credential: seal("stg-sandbox-token-1"),
    refreshToken: null,
    expiresAt: null,
    status: "enabled",
    plan: "Staging",
    usageNote: "Simulated staging slot (zero real spend)",
    earningsMicros: 0,
    lastChecked: "staging seeded",
    createdAt: "2026-11-30",
    egressIpId: "ip_stg_sgp_01",
    requestsServed: 12,
    rateLimitHits: 0,
  },
  {
    id: "stg-codex-sandbox-2",
    providerId: "codex",
    label: "[STG] Sandbox Backup",
    credential: seal("stg-sandbox-token-2"),
    refreshToken: null,
    expiresAt: null,
    status: "enabled",
    plan: "Staging",
    usageNote: "Simulated staging slot (zero real spend)",
    earningsMicros: 0,
    lastChecked: "staging seeded",
    createdAt: "2026-11-30",
    egressIpId: "ip_stg_iad_01",
    requestsServed: 4,
    rateLimitHits: 0,
  },
];

const STAGING_GATEWAY_MODELS: (typeof gatewayProviderModels.$inferInsert)[] = [
  {
    providerId: "codex",
    modelId: "gpt-5.6-luna",
    marketInMicros: 36,
    marketOutMicros: 205,
    earningsMicros: 0,
    requests: 120,
    tokens: 1850000,
    cachedTokens: 640000,
  },
  {
    providerId: "codex",
    modelId: "gpt-5.6-sol",
    marketInMicros: 2101,
    marketOutMicros: 13104,
    earningsMicros: 0,
    requests: 42,
    tokens: 340000,
    cachedTokens: 90000,
  },
  {
    providerId: "codex",
    modelId: "gpt-6-astra",
    marketInMicros: 9968,
    marketOutMicros: 30583,
    earningsMicros: 0,
    requests: 19,
    tokens: 210000,
    cachedTokens: 75000,
  },
].map((row) => ({ ...row, serving: true, askPct: 88 }));

async function main(): Promise<void> {
  console.log(`Migrating staging database (${dbVerdict.maskedTarget})...`);
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });

  const [existing] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(consoleUsers);
  const existingUsers = Number(existing?.count ?? 0);

  if (existingUsers > 0 && !resetRequested) {
    console.log(
      `Staging database (${dbVerdict.maskedTarget}) already holds ${existingUsers} console users; skipping seed (pass --reset to overwrite).`,
    );
    return;
  }

  const nowMs = Date.now();
  await db.transaction(async (tx) => {
    await tx.delete(ticketMessages);
    await tx.delete(tickets);
    await tx.delete(auditLogs);
    await tx.delete(gatewayProviderModels);
    await tx.delete(gatewayAccounts);
    await tx.delete(gatewayProviders);
    await tx.delete(egressIps);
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
    await tx.insert(combos).values(
      COMBOS.map((combo) => ({
        ...toComboRow(combo),
        isSystem: true,
        userId: null,
      })),
    );
    if (stepRows.length) await tx.insert(comboSteps).values(stepRows);

    await tx.insert(traces).values(
      TRACES.slice(0, 24).map((trace) => ({
        ...toTraceRow(trace),
        id: `stg_${trace.id}`,
        userId: "usr_stg_demo",
        note: "[staging:synthetic] sanitized QA fixture trace",
      })),
    );

    await tx.insert(ledgerEntries).values(
      LEDGER.slice(0, 8).map((entry, idx) => ({
        ...toLedgerRow(entry),
        id: `stg_${entry.id}`,
        userId: "usr_stg_demo",
        reference: `stg_ref_${idx + 1}`,
        txHash: `0xstg${String(idx + 1).padStart(45, "0")}`,
      })),
    );

    await tx.insert(publisherNodes).values(NODES.map(toNodeRow));
    await tx.insert(pops).values(POPS.map(toPopRow));
    await tx.insert(statusRegions).values(STATUS_REGIONS.map(toStatusRegionRow));
    await tx.insert(policyRows).values(POLICY_ROWS.map(toPolicyRow));

    await tx.insert(apiKeys).values(
      KEY_ROWS.map((key) => {
        const secret = stagingDemoSecret(key.id);
        return {
          ...toKeyRow(key),
          name: `[STG] ${key.name}`,
          prefix: `${secret.slice(0, 14)}...${secret.slice(-4)}`,
          userId: "usr_stg_demo",
          keyHash: createHash("sha256").update(secret).digest("hex"),
        };
      }),
    );

    await tx.insert(consoleUsers).values([
      {
        id: "usr_stg_demo",
        email: "demo@staging.cortexgate.local",
        name: "Staging QA User",
        role: "user",
        status: "active",
        passwordHash: hashPassword("cortexgate-demo"),
        createdAt: "2026-11-30",
        lastLoginAt: null,
      },
      {
        id: "usr_stg_admin",
        email: "admin@staging.cortexgate.local",
        name: "Staging Admin",
        role: "admin",
        status: "active",
        passwordHash: hashPassword("cortexgate-admin"),
        createdAt: "2026-11-30",
        lastLoginAt: null,
      },
    ]);

    await tx.insert(egressIps).values(STAGING_EGRESS_IP_ROWS);
    await tx.insert(gatewayProviders).values(STAGING_PROVIDER_ROWS);
    await tx.insert(gatewayAccounts).values(STAGING_ACCOUNT_ROWS);
    await tx.insert(gatewayProviderModels).values(STAGING_GATEWAY_MODELS);

    await tx.insert(tickets).values([
      {
        id: "tkt_stg_1001",
        ticketNumber: "STG-1001",
        userId: "usr_stg_demo",
        subject: "[STAGING] Verify failover behavior in simulated upstream mode",
        category: "routing",
        priority: "normal",
        status: "open",
        assignedAdminId: "usr_stg_admin",
        relatedTraceId: null,
        relatedProviderId: "codex",
        slaDueAt: new Date(nowMs + 24 * 3600_000),
        firstResponseAt: null,
        resolvedAt: null,
        createdAt: new Date(nowMs - 30 * 60_000),
        updatedAt: new Date(nowMs - 30 * 60_000),
      },
    ]);

    await tx.insert(ticketMessages).values([
      {
        id: "tmsg_stg_1001_1",
        ticketId: "tkt_stg_1001",
        authorId: "usr_stg_demo",
        authorRole: "user",
        body: "Sanitized staging ticket record for QA validation.",
        isInternal: false,
        createdAt: new Date(nowMs - 30 * 60_000),
      },
    ]);

    await tx.insert(auditLogs).values([
      {
        id: `aud_stg_${nowMs.toString(16)}`,
        actorUserId: "usr_stg_admin",
        actorEmail: "admin@staging.cortexgate.local",
        actorRole: "admin",
        action: resetRequested ? "staging.reset" : "staging.setup",
        targetType: "database",
        targetId: dbVerdict.maskedTarget,
        detail: {
          environment: "staging",
          reset: resetRequested,
          keyPrefix: STAGING_KEY_PREFIX,
        },
        createdAt: new Date(nowMs),
      },
    ]);
  });

  console.log(
    `Staging DB (${dbVerdict.maskedTarget}) ready: synthetic users (demo@staging.cortexgate.local / admin@staging.cortexgate.local), ` +
      `keys (${STAGING_KEY_PREFIX}demo-*), ${MODELS.length} models, ${STAGING_EGRESS_IP_ROWS.length} sandbox egress proxies.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
