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
import { seal } from "../crypto";
import { assertDatabaseMatchesEnv, getRuntimeEnv } from "../env";
import {
  apiKeys,
  auditLogs,
  comboSteps,
  consoleUsers,
  combos,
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
} from "./schema";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const runtimeEnv = getRuntimeEnv();
if (runtimeEnv === "production" && process.env.CONFIRM_PROD_SEED !== "yes") {
  console.error(
    "BLOCKED: db:seed overwrites every table and cannot run in production unless CONFIRM_PROD_SEED=yes.",
  );
  process.exit(1);
}
const dbCheck = assertDatabaseMatchesEnv(url, runtimeEnv);
if (!dbCheck.ok) {
  console.error(`BLOCKED: ${dbCheck.reason}`);
  process.exit(1);
}

const pool = new Pool({ connectionString: url, max: 1 });
const db = drizzle({ client: pool });

/** The demo secret for a seeded key. Public by design: this is a concept app, not a service. */
export const demoSecret = (keyId: string) => `sk-cg-demo-${keyId.replace(/_/g, "-")}`;

const stepRows = COMBOS.flatMap((combo) =>
  combo.steps.flatMap((step, position) => toComboStepRow(combo.id, position, step)),
);

const EGRESS_IP_ROWS: (typeof egressIps.$inferInsert)[] = [
  {
    id: "ip_sgp_01",
    label: "SGP Edge Static 01",
    ipAddress: "203.0.113.11",
    region: "ap-southeast",
    mode: "proxy_url",
    proxyUrlSealed: seal("http://sgp01:demo@203.0.113.11:8080"),
    maxAccountsGlobal: 10,
    enabled: true,
    healthStatus: "healthy",
    lastLatencyMs: 24,
    lastCheckedAt: "2026-11-29T11:55:00Z",
    notes: "Primary Singapore static NAT gateway",
    createdAt: "2026-11-20",
  },
  {
    id: "ip_iad_01",
    label: "IAD Edge Static 01",
    ipAddress: "203.0.113.22",
    region: "us-east",
    mode: "proxy_url",
    proxyUrlSealed: seal("http://iad01:demo@203.0.113.22:8080"),
    maxAccountsGlobal: 10,
    enabled: true,
    healthStatus: "healthy",
    lastLatencyMs: 31,
    lastCheckedAt: "2026-11-29T11:55:00Z",
    notes: "Ashburn static egress pool A",
    createdAt: "2026-11-20",
  },
  {
    id: "ip_fra_01",
    label: "FRA Edge Static 01",
    ipAddress: "198.51.100.44",
    region: "eu-central",
    mode: "proxy_url",
    proxyUrlSealed: seal("http://fra01:demo@198.51.100.44:8080"),
    maxAccountsGlobal: 8,
    enabled: true,
    healthStatus: "degraded",
    lastLatencyMs: 142,
    lastCheckedAt: "2026-11-29T11:50:00Z",
    notes: "Frankfurt EU residency static egress",
    createdAt: "2026-11-20",
  },
  {
    id: "ip_tyo_01",
    label: "TYO Direct NIC 01",
    ipAddress: "198.51.100.55",
    region: "ap-northeast",
    mode: "local_interface",
    proxyUrlSealed: null,
    maxAccountsGlobal: 6,
    enabled: true,
    healthStatus: "healthy",
    lastLatencyMs: 19,
    lastCheckedAt: "2026-11-29T11:55:00Z",
    notes: "Tokyo bare-metal local interface binding",
    createdAt: "2026-11-20",
  },
];

// Ids match lib/providers/registry.ts; baseUrl "" falls back to the adapter's <PREFIX>_BASE_URL.
const GATEWAY_PROVIDER_ROWS: (typeof gatewayProviders.$inferInsert)[] = [
  { id: "codebuddy", label: "CodeBuddy", protocol: "openai", requireStaticIp: false },
  { id: "codebuddy-cn", label: "CodeBuddy CN", protocol: "openai", requireStaticIp: false },
  { id: "deepaicode", label: "DeepAICode", protocol: "openai", requireStaticIp: false },
  { id: "cline", label: "Cline", protocol: "openai", requireStaticIp: false },
  { id: "codex", label: "Codex", protocol: "responses", requireStaticIp: true },
  { id: "claude", label: "Claude", protocol: "anthropic", requireStaticIp: false },
].map((p) => ({
  ...p,
  baseUrl: "",
  enabled: true,
  askPct: 88,
  maxConcurrent: 4,
  maxAccountsPerIp: 2,
  ipStrategy: "strict_sticky" as const,
}));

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
    egressIpId: "ip_sgp_01",
    requestsServed: 312,
    rateLimitHits: 1,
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
    egressIpId: "ip_iad_01",
    requestsServed: 184,
    rateLimitHits: 0,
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

const nowMs = Date.now();
const TICKET_ROWS: (typeof tickets.$inferInsert)[] = [
  {
    id: "tkt_1001",
    ticketNumber: "CG-1001",
    userId: "usr_demo",
    subject: "Rate limit spikes on combo/coding-pro primary hop",
    category: "routing",
    priority: "high",
    status: "in_progress",
    assignedAdminId: "usr_admin",
    relatedTraceId: "req_94a2f0c",
    relatedProviderId: "codex",
    slaDueAt: new Date(nowMs + 4 * 3600_000),
    firstResponseAt: new Date(nowMs - 45 * 60_000),
    resolvedAt: null,
    createdAt: new Date(nowMs - 90 * 60_000),
    updatedAt: new Date(nowMs - 30 * 60_000),
  },
  {
    id: "tkt_1002",
    ticketNumber: "CG-1002",
    userId: "usr_demo",
    subject: "Confirm USDC BASE deposit settlement reference",
    category: "billing",
    priority: "normal",
    status: "resolved",
    assignedAdminId: "usr_admin",
    relatedTraceId: null,
    relatedProviderId: null,
    slaDueAt: new Date(nowMs + 24 * 3600_000),
    firstResponseAt: new Date(nowMs - 18 * 3600_000),
    resolvedAt: new Date(nowMs - 16 * 3600_000),
    createdAt: new Date(nowMs - 20 * 3600_000),
    updatedAt: new Date(nowMs - 16 * 3600_000),
  },
  {
    id: "tkt_1003",
    ticketNumber: "CG-1003",
    userId: "usr_demo",
    subject: "Increase spend cap on Production Coding Agent key",
    category: "api_key",
    priority: "low",
    status: "open",
    assignedAdminId: null,
    relatedTraceId: null,
    relatedProviderId: null,
    slaDueAt: new Date(nowMs + 48 * 3600_000),
    firstResponseAt: null,
    resolvedAt: null,
    createdAt: new Date(nowMs - 15 * 60_000),
    updatedAt: new Date(nowMs - 15 * 60_000),
  },
];

const TICKET_MESSAGE_ROWS: (typeof ticketMessages.$inferInsert)[] = [
  {
    id: "tmsg_1001_1",
    ticketId: "tkt_1001",
    authorId: "usr_demo",
    authorRole: "user",
    body: "Saw a 429 on req_94a2f0c before failover kicked in to GPT-5. Can you verify sticky IP isolation on the codex pool?",
    isInternal: false,
    createdAt: new Date(nowMs - 90 * 60_000),
  },
  {
    id: "tmsg_1001_2",
    ticketId: "tkt_1001",
    authorId: "usr_admin",
    authorRole: "admin",
    body: "Checked trace req_94a2f0c: primary failed over in 8.2ms with zero double billing. Both codex accounts are pinned to separate static egress IPs.",
    isInternal: false,
    createdAt: new Date(nowMs - 45 * 60_000),
  },
  {
    id: "tmsg_1001_3",
    ticketId: "tkt_1001",
    authorId: "usr_admin",
    authorRole: "admin",
    body: "Internal check: codex-oauth-1 pinned to ip_sgp_01 (203.0.113.11) and codex-oauth-2 pinned to ip_iad_01 (203.0.113.22). Monitoring 429 rate for 24h.",
    isInternal: true,
    createdAt: new Date(nowMs - 30 * 60_000),
  },
  {
    id: "tmsg_1002_1",
    ticketId: "tkt_1002",
    authorId: "usr_demo",
    authorRole: "user",
    body: "Wanted to confirm our recent USDC BASE wallet top-up posted to the running ledger.",
    isInternal: false,
    createdAt: new Date(nowMs - 20 * 3600_000),
  },
  {
    id: "tmsg_1002_2",
    ticketId: "tkt_1002",
    authorId: "usr_admin",
    authorRole: "admin",
    body: "Confirmed on ledger_entries: the deposit credited under advisory lock and your balance updated immediately.",
    isInternal: false,
    createdAt: new Date(nowMs - 16 * 3600_000),
  },
  {
    id: "tmsg_1003_1",
    ticketId: "tkt_1003",
    authorId: "usr_demo",
    authorRole: "user",
    body: "Please advise on recommended per-key spend cap for our CI agent fleet next sprint.",
    isInternal: false,
    createdAt: new Date(nowMs - 15 * 60_000),
  },
];

const AUDIT_LOG_ROWS: (typeof auditLogs.$inferInsert)[] = [
  {
    id: "aud_0001",
    actorUserId: "usr_admin",
    actorEmail: "admin@cortexgate.ai",
    actorRole: "admin",
    action: "egress_ip.assign",
    targetType: "gateway_account",
    targetId: "codex-oauth-1",
    detail: { providerId: "codex", egressIpId: "ip_sgp_01", ipAddress: "203.0.113.11" },
    createdAt: new Date(nowMs - 2 * 3600_000),
  },
  {
    id: "aud_0002",
    actorUserId: "usr_admin",
    actorEmail: "admin@cortexgate.ai",
    actorRole: "admin",
    action: "ticket.reply",
    targetType: "ticket",
    targetId: "tkt_1001",
    detail: { ticketNumber: "CG-1001", status: "in_progress", isInternal: false },
    createdAt: new Date(nowMs - 45 * 60_000),
  },
];

// package.json is CJS, so no top-level await. One transaction: a failed seed never leaves the
// tables half-wiped.
async function main() {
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
    // drizzle rejects .values([]); skip the insert entirely when no combo has steps.
    if (stepRows.length) await tx.insert(comboSteps).values(stepRows);
    await tx.insert(traces).values(
      TRACES.map((trace) => ({
        ...toTraceRow(trace),
        userId: "usr_demo",
      })),
    );
    await tx.insert(ledgerEntries).values(
      LEDGER.map((entry) => ({
        ...toLedgerRow(entry),
        userId: "usr_demo",
      })),
    );
    await tx.insert(publisherNodes).values(NODES.map(toNodeRow));
    await tx.insert(pops).values(POPS.map(toPopRow));
    await tx.insert(statusRegions).values(STATUS_REGIONS.map(toStatusRegionRow));
    await tx.insert(policyRows).values(POLICY_ROWS.map(toPolicyRow));
    // Demo keys get a documented secret so the curl examples work; the secret is derived, not
    // stored, and verification is a hash comparison like any other key.
    await tx.insert(apiKeys).values(
      KEY_ROWS.map((key) => ({
        ...toKeyRow(key),
        userId: "usr_demo",
        keyHash: createHash("sha256").update(demoSecret(key.id)).digest("hex"),
      })),
    );
    // The console is login-gated; seed the demo user and platform admin operator.
    await tx.insert(consoleUsers).values([
      {
        id: "usr_demo",
        email: "demo@cortexgate.ai",
        name: "Demo Operator",
        role: "user",
        status: "active",
        passwordHash: hashPassword("cortexgate-demo"),
        createdAt: "2026-11-20",
        lastLoginAt: null,
      },
      {
        id: "usr_admin",
        email: "admin@cortexgate.ai",
        name: "Platform Admin",
        role: "admin",
        status: "active",
        passwordHash: hashPassword("cortexgate-admin"),
        createdAt: "2026-11-20",
        lastLoginAt: null,
      },
    ]);
    await tx.insert(egressIps).values(EGRESS_IP_ROWS);
    await tx.insert(gatewayProviders).values(GATEWAY_PROVIDER_ROWS);
    await tx.insert(gatewayAccounts).values(GATEWAY_ACCOUNT_ROWS);
    await tx.insert(gatewayProviderModels).values(GATEWAY_MODEL_ROWS);
    await tx.insert(tickets).values(TICKET_ROWS);
    await tx.insert(ticketMessages).values(TICKET_MESSAGE_ROWS);
    await tx.insert(auditLogs).values(AUDIT_LOG_ROWS);
  });

  console.log(
    `seeded ${PROVIDERS.length} providers, ${MODELS.length} models, ${COMBOS.length} combos, ` +
      `${stepRows.length} steps, ${TRACES.length} traces, ${LEDGER.length} ledger entries, ` +
      `${NODES.length} nodes, ${POPS.length} pops, ${STATUS_REGIONS.length} regions, ` +
      `${POLICY_ROWS.length} policies, ${KEY_ROWS.length} keys, ${EGRESS_IP_ROWS.length} egress IPs, ` +
      `${GATEWAY_PROVIDER_ROWS.length} gateway providers, ${GATEWAY_ACCOUNT_ROWS.length} accounts, ` +
      `${GATEWAY_MODEL_ROWS.length} gateway models, 2 console users, ` +
      `${TICKET_ROWS.length} tickets, ${TICKET_MESSAGE_ROWS.length} ticket messages, ${AUDIT_LOG_ROWS.length} audit logs`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
