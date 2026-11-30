import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { hashPassword } from "../../lib/auth.ts";
import {
  displayPrefix,
  getUserBalanceMicros,
  hashKey,
  verifyKey,
} from "../../lib/db/keys.ts";
import {
  getConsoleData,
  getDb,
  getTicketThread,
  listAuditLogs,
  listConsoleUsers,
  listEgressIps,
  listTicketsForViewer,
} from "../../lib/db/queries.ts";
import {
  apiKeys,
  combos,
  comboSteps,
  consoleUsers,
  ledgerEntries,
  traces,
} from "../../lib/db/schema.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

after(async () => {
  await getDb()?.$client.end();
});

test("verifyKey exposes userId and getUserBalanceMicros returns latest tenant balance", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const key = await verifyKey("sk-cg-demo-key-prod");
  assert.ok(key);
  assert.equal(key.userId, "usr_demo");

  const demoBalance = await getUserBalanceMicros(db, "usr_demo");
  assert.equal(demoBalance, 48_720_000);

  const missingBalance = await getUserBalanceMicros(db, "usr_does_not_exist");
  assert.equal(missingBalance, 0);
});

test("getConsoleData isolates keys, ledger, traces, and non-system combos per user", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const tag = randomUUID().slice(0, 8);
  const tenantId = `usr_tenant_${tag}`;
  const tenantKeyId = `key_tenant_${tag}`;
  const tenantLedId = `led_tenant_${tag}`;
  const tenantTraceId = `req_tenant_${tag}`;
  const tenantComboId = `cbo_tenant_${tag}`;
  const secret = `sk-cg-tenant-${randomUUID()}`;

  try {
    await db.insert(consoleUsers).values({
      id: tenantId,
      email: `tenant-${tag}@example.com`,
      name: "Tenant Test",
      role: "user",
      status: "active",
      passwordHash: hashPassword("password123"),
      createdAt: "2026-11-29",
      lastLoginAt: null,
    });

    await db.insert(ledgerEntries).values({
      id: tenantLedId,
      userId: tenantId,
      date: "2026-11-29 12:00",
      type: "STARTER CREDIT",
      rail: "GRANT",
      reference: "grant_signup",
      txHash: `grant_${tag}`,
      tokens: 0,
      amountMicros: 2_000_000,
      balanceAfterMicros: 2_000_000,
    });

    await db.insert(apiKeys).values({
      id: tenantKeyId,
      userId: tenantId,
      name: "Tenant Only Key",
      prefix: displayPrefix(secret),
      keyHash: hashKey(secret),
      allowedRoutes: ["All models"],
      spendMicros: 0,
      reservedMicros: 0,
      capMicros: 1_000_000,
      lastUsed: "never",
      zeroRetention: true,
      createdAt: "2026-11-29",
    });

    await db.insert(traces).values({
      id: tenantTraceId,
      userId: tenantId,
      time: "12:00:00",
      route: "direct",
      modelId: "openai/gpt-5",
      pop: "SGP-01",
      ttftMs: 95,
      tokensIn: 120,
      tokensOut: 40,
      costMicros: 50,
      status: "200 OK",
      reasoningTokens: 0,
    });

    await db.insert(combos).values({
      id: tenantComboId,
      slug: `combo/tenant-${tag}`,
      name: "Tenant Custom Combo",
      status: "active",
      description: "Private combo",
      volumePerWeek: 0,
      cacheHitPct: 0,
      avgDiscountPct: 0,
      activeRequests: 0,
      avgTtftMs: 0,
      stickyCache: true,
      reasoning: "medium",
      priceCeilingMicros: 1_000_000,
      hedgeMs: 900,
      userId: tenantId,
      isSystem: false,
    });

    await db.insert(comboSteps).values({
      comboId: tenantComboId,
      position: 0,
      modelId: "openai/gpt-5",
      role: "PRIMARY",
      trigger: "Entry point",
      rateMicros: 580_000,
      cache: "Sticky 1h",
      share: 1,
    });

    const tenantData = await getConsoleData({ userId: tenantId, role: "user" });
    assert.equal(tenantData.balance, 2);
    assert.deepEqual(
      tenantData.apiKeys.map((k) => k.id),
      [tenantKeyId],
    );
    assert.deepEqual(
      tenantData.ledger.map((l) => l.id),
      [tenantLedId],
    );
    assert.deepEqual(
      tenantData.traces.map((t) => t.id),
      [tenantTraceId],
    );
    assert.ok(tenantData.combos.some((c) => c.id === tenantComboId));
    assert.ok(tenantData.combos.some((c) => c.isSystem === true));

    // Demo user must never see tenant's private rows, even right after tenant load.
    const demoData = await getConsoleData({ userId: "usr_demo", role: "user" });
    assert.ok(demoData.apiKeys.every((k) => k.id !== tenantKeyId));
    assert.ok(demoData.ledger.every((l) => l.id !== tenantLedId));
    assert.ok(demoData.traces.every((t) => t.id !== tenantTraceId));
    assert.ok(demoData.combos.every((c) => c.id !== tenantComboId));

    // Admin sees rows across tenants.
    const adminData = await getConsoleData({ userId: "usr_admin", role: "admin" });
    assert.ok(adminData.apiKeys.some((k) => k.id === tenantKeyId));
    assert.ok(adminData.apiKeys.some((k) => k.id === "key_prod"));
    assert.ok(adminData.combos.some((c) => c.id === tenantComboId));
  } finally {
    await db.delete(comboSteps).where(eq(comboSteps.comboId, tenantComboId));
    await db.delete(combos).where(eq(combos.id, tenantComboId));
    await db.delete(traces).where(eq(traces.id, tenantTraceId));
    await db.delete(apiKeys).where(eq(apiKeys.id, tenantKeyId));
    await db.delete(ledgerEntries).where(eq(ledgerEntries.id, tenantLedId));
    await db.delete(consoleUsers).where(eq(consoleUsers.id, tenantId));
  }
});

test("ticket, egress IP, audit log, and console user helpers enforce privacy and return seeded rows", { skip }, async () => {
  const demoTickets = await listTicketsForViewer({ userId: "usr_demo", role: "user" });
  assert.equal(demoTickets.length, 3);

  const otherUserTickets = await listTicketsForViewer({ userId: "usr_other", role: "user" });
  assert.equal(otherUserTickets.length, 0);

  const demoThread = await getTicketThread("tkt_1001", { userId: "usr_demo", role: "user" });
  assert.ok(demoThread);
  assert.equal(demoThread.messages.length, 2);
  assert.ok(demoThread.messages.every((m) => m.isInternal === false));

  const adminThread = await getTicketThread("tkt_1001", { userId: "usr_admin", role: "admin" });
  assert.ok(adminThread);
  assert.equal(adminThread.messages.length, 3);
  assert.ok(adminThread.messages.some((m) => m.isInternal === true));

  const deniedThread = await getTicketThread("tkt_1001", { userId: "usr_other", role: "user" });
  assert.equal(deniedThread, null);

  const ips = await listEgressIps();
  assert.equal(ips.length, 4);
  const sgp = ips.find((ip) => ip.id === "ip_sgp_01");
  const iad = ips.find((ip) => ip.id === "ip_iad_01");
  assert.equal(sgp?.assignedAccountCount, 1);
  assert.equal(iad?.assignedAccountCount, 1);
  assert.equal(sgp?.maskedProxyUrl, "http://***@203.0.113.11:8080");

  const logs = await listAuditLogs({ limit: 10 });
  assert.ok(logs.length >= 2);

  const users = await listConsoleUsers();
  assert.ok(users.some((u) => u.email === "admin@cortexgate.ai" && u.role === "admin"));
  assert.ok(users.some((u) => u.email === "demo@cortexgate.ai" && u.role === "user"));
});
