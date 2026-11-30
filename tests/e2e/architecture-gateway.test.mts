import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { eq, inArray } from "drizzle-orm";
import { GET as healthGet } from "../../app/api/health/route.ts";
import { GET as metricsGet } from "../../app/api/metrics/route.ts";
import { POST as chatPost } from "../../app/api/v1/chat/completions/route.ts";
import { GET as tracesGet } from "../../app/api/v1/traces/route.ts";
import { catalogCache } from "../../lib/cache.ts";
import { upstreamBreakers } from "../../lib/circuit-breaker.ts";
import { seal } from "../../lib/crypto.ts";
import { displayPrefix, hashKey } from "../../lib/db/keys.ts";
import { getDb } from "../../lib/db/queries.ts";
import {
  apiKeys,
  backgroundJobs,
  comboSteps,
  combos,
  gatewayAccounts,
  gatewayProviderModels,
  gatewayProviders,
  idempotencyRecords,
  rateLimits,
  traces,
} from "../../lib/db/schema.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

const secret = `sk-cg-arch-${randomUUID()}`;
const keyId = `key_arch_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const comboId = `cbo_arch_${randomUUID().slice(0, 8)}`;
const comboSlug = `combo/arch-failover-${randomUUID().slice(0, 6)}`;
const failingAcct = `acct_arch_fail_${randomUUID().slice(0, 6)}`;
const backupAcct = `acct_arch_ok_${randomUUID().slice(0, 6)}`;

let failingServer: Server;
let backupServer: Server;
let deepaiCalls = 0;
let clineCalls = 0;
let clineSnap: typeof gatewayProviders.$inferSelect;
let deepaiSnap: typeof gatewayProviders.$inferSelect;
const cleanupTraceIds: string[] = [];
const cleanupIdemKeys: string[] = [];

before(async () => {
  if (skip) return;
  const db = getDb();
  assert.ok(db);

  failingServer = createServer((_req, res) => {
    deepaiCalls += 1;
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "upstream bad gateway" }));
  });
  await new Promise<void>((resolve) => failingServer.listen(0, "127.0.0.1", resolve));
  const failAddr = failingServer.address();
  assert.ok(failAddr && typeof failAddr === "object");

  backupServer = createServer((_req, res) => {
    clineCalls += 1;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        id: "chatcmpl_backup",
        object: "chat.completion",
        choices: [{ index: 0, message: { role: "assistant", content: "Backup answered" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 12, completion_tokens: 5 },
      }),
    );
  });
  await new Promise<void>((resolve) => backupServer.listen(0, "127.0.0.1", resolve));
  const okAddr = backupServer.address();
  assert.ok(okAddr && typeof okAddr === "object");

  const [dSnap] = await db.select().from(gatewayProviders).where(eq(gatewayProviders.id, "deepaicode"));
  const [cSnap] = await db.select().from(gatewayProviders).where(eq(gatewayProviders.id, "cline"));
  assert.ok(dSnap && cSnap);
  deepaiSnap = dSnap;
  clineSnap = cSnap;

  await db
    .update(gatewayProviders)
    .set({ baseUrl: `http://127.0.0.1:${failAddr.port}`, enabled: true, maxConcurrent: 8 })
    .where(eq(gatewayProviders.id, "deepaicode"));
  await db
    .update(gatewayProviders)
    .set({ baseUrl: `http://127.0.0.1:${okAddr.port}`, enabled: true, askPct: 80, maxConcurrent: 8 })
    .where(eq(gatewayProviders.id, "cline"));

  await db.insert(gatewayAccounts).values([
    {
      id: failingAcct,
      providerId: "deepaicode",
      label: "Arch failing",
      credential: seal("fail-tok"),
      refreshToken: null,
      expiresAt: null,
      status: "enabled",
      plan: "Manual",
      usageNote: "-",
      earningsMicros: 0,
      lastChecked: "-",
      createdAt: "2026-11-29",
    },
    {
      id: backupAcct,
      providerId: "cline",
      label: "Arch backup",
      credential: seal("ok-tok"),
      refreshToken: null,
      expiresAt: null,
      status: "enabled",
      plan: "Manual",
      usageNote: "-",
      earningsMicros: 0,
      lastChecked: "-",
      createdAt: "2026-11-29",
    },
  ]);

  await db
    .insert(gatewayProviderModels)
    .values({
      providerId: "cline",
      modelId: "deepseek/deepseek-v4",
      serving: true,
      askPct: 80,
      marketInMicros: 70_000,
      marketOutMicros: 280_000,
      earningsMicros: 0,
      requests: 0,
      tokens: 0,
      cachedTokens: 0,
    })
    .onConflictDoNothing();

  await db.insert(combos).values({
    id: comboId,
    slug: comboSlug,
    name: "Arch E2E Failover",
    status: "active",
    description: "Test 3-step chain",
    volumePerWeek: 0,
    cacheHitPct: 0,
    avgDiscountPct: 0,
    activeRequests: 0,
    avgTtftMs: 0,
    stickyCache: true,
    reasoning: "medium",
    priceCeilingMicros: 1_000_000,
    hedgeMs: 900,
  });

  await db.insert(comboSteps).values([
    {
      comboId,
      position: 0,
      modelId: "openai/gpt-5",
      role: "PRIMARY",
      trigger: "primary",
      rateMicros: 200_000,
      cache: "None",
      share: 0.7,
    },
    {
      comboId,
      position: 1,
      modelId: "deepseek/deepseek-v4",
      role: "FALLBACK 1",
      trigger: "on error",
      rateMicros: 70_000,
      cache: "None",
      share: 0.3,
    },
  ]);

  await db.insert(apiKeys).values({
    id: keyId,
    name: "arch e2e key",
    prefix: displayPrefix(secret),
    keyHash: hashKey(secret),
    allowedRoutes: ["All models"],
    spendMicros: 0,
    reservedMicros: 0,
    capMicros: 20_000_000,
    lastUsed: "never",
    zeroRetention: true,
    createdAt: "2026-11-29",
  });

  catalogCache.clear();
  upstreamBreakers.reset();
});

after(async () => {
  const db = getDb();
  if (db) {
    if (cleanupTraceIds.length > 0) {
      await db.delete(traces).where(inArray(traces.id, cleanupTraceIds));
      await db
        .delete(backgroundJobs)
        .where(inArray(backgroundJobs.id, cleanupTraceIds.map((id) => `rollup:${id}`)));
    }
    if (cleanupIdemKeys.length > 0) {
      await db
        .delete(idempotencyRecords)
        .where(inArray(idempotencyRecords.key, cleanupIdemKeys.map((k) => `/api/v1/chat/completions:${k}`)));
    }
    await db.delete(comboSteps).where(eq(comboSteps.comboId, comboId));
    await db.delete(combos).where(eq(combos.id, comboId));
    await db.delete(gatewayAccounts).where(inArray(gatewayAccounts.id, [failingAcct, backupAcct]));
    await db
      .delete(rateLimits)
      .where(inArray(rateLimits.bucketKey, [`gw:key:${keyId}`, "gw:ip:local"]));
    await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
    if (deepaiSnap) {
      await db.update(gatewayProviders).set(deepaiSnap).where(eq(gatewayProviders.id, "deepaicode"));
    }
    if (clineSnap) {
      await db.update(gatewayProviders).set(clineSnap).where(eq(gatewayProviders.id, "cline"));
    }
  }
  await Promise.all([
    new Promise<void>((r) => failingServer?.close(() => r())),
    new Promise<void>((r) => backupServer?.close(() => r())),
  ]);
  catalogCache.clear();
  upstreamBreakers.reset();
  await db?.$client.end();
});

test("Idempotency-Key replays exact non-streaming JSON without re-billing and rejects payload conflicts with 409", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const idemKey = `idem_${randomUUID()}`;
  cleanupIdemKeys.push(idemKey);

  const callsBefore = clineCalls;
  const bodyPayload = {
    model: "anthropic/claude-3.7-sonnet",
    messages: [{ role: "user", content: "once only" }],
    stream: false,
  };

  const firstRes = await chatPost(
    new Request("http://localhost/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        "x-cortexgate-provider": "cline",
        "idempotency-key": idemKey,
      },
      body: JSON.stringify(bodyPayload),
    }),
  );
  assert.equal(firstRes.status, 200);
  const traceId = firstRes.headers.get("x-cortexgate-trace-id") ?? "";
  cleanupTraceIds.push(traceId);
  assert.equal(clineCalls, callsBefore + 1);
  const firstJson = await firstRes.json();

  const [keyAfterFirst] = await db.select().from(apiKeys).where(eq(apiKeys.id, keyId));
  assert.ok(keyAfterFirst);
  assert.equal(keyAfterFirst.reservedMicros, 0);

  // Exact retry replays cached payload without touching upstream or adding spend.
  const replayRes = await chatPost(
    new Request("http://localhost/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        "x-cortexgate-provider": "cline",
        "idempotency-key": idemKey,
      },
      body: JSON.stringify(bodyPayload),
    }),
  );
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.headers.get("x-idempotent-replay"), "true");
  assert.equal(clineCalls, callsBefore + 1);
  assert.deepEqual(await replayRes.json(), firstJson);

  const [keyAfterReplay] = await db.select().from(apiKeys).where(eq(apiKeys.id, keyId));
  assert.equal(keyAfterReplay?.spendMicros, keyAfterFirst.spendMicros);

  // Same key with mutated prompt returns 409 conflict.
  const conflictRes = await chatPost(
    new Request("http://localhost/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        "x-cortexgate-provider": "cline",
        "idempotency-key": idemKey,
      },
      body: JSON.stringify({
        model: "anthropic/claude-3.7-sonnet",
        messages: [{ role: "user", content: "different prompt!" }],
        stream: false,
      }),
    }),
  );
  assert.equal(conflictRes.status, 409);
});

test("combo failover recovers from failing primary upstream and records FAILOVER trace", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const callsBeforeBackup = clineCalls;

  const res = await chatPost(
    new Request("http://localhost/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        "x-cortexgate-provider": "deepaicode",
      },
      body: JSON.stringify({
        model: comboSlug,
        messages: [{ role: "user", content: "trigger failover" }],
        stream: false,
      }),
    }),
  );

  assert.equal(res.status, 200);
  const traceId = res.headers.get("x-cortexgate-trace-id") ?? "";
  cleanupTraceIds.push(traceId);
  const json = (await res.json()) as { model: string; choices: { message: { content: string } }[] };
  assert.equal(json.model, "deepseek/deepseek-v4");
  assert.equal(json.choices[0]?.message.content, "Backup answered");
  assert.ok(deepaiCalls >= 1);
  assert.equal(clineCalls, callsBeforeBackup + 1);

  const [traceRow] = await db.select().from(traces).where(eq(traces.id, traceId));
  assert.equal(traceRow?.status, "FAILOVER");
  assert.equal(traceRow?.modelId, "deepseek/deepseek-v4");
});

test("health, metrics (JSON + Prom), and cursor-paginated traces APIs respond cleanly", { skip }, async () => {
  const health = await healthGet();
  assert.equal(health.status, 200);
  const healthJson = (await health.json()) as { status: string; database: string; pool: { total: number } };
  assert.equal(healthJson.status, "ok");
  assert.equal(healthJson.database, "connected");
  assert.ok(healthJson.pool.total >= 1);

  const metricsJsonRes = await metricsGet(new Request("http://localhost/api/metrics"));
  assert.equal(metricsJsonRes.status, 200);
  const metricsData = (await metricsJsonRes.json()) as { signals: { traffic: { total: number } } };
  assert.ok(metricsData.signals.traffic.total >= 1);

  const metricsPromRes = await metricsGet(new Request("http://localhost/api/metrics?format=prom"));
  assert.equal(metricsPromRes.status, 200);
  const promBody = await metricsPromRes.text();
  assert.ok(promBody.includes("cortexgate_requests_total"));
  assert.ok(promBody.includes("cortexgate_gateway_latency_ms"));

  const unauthTraces = await tracesGet(new Request("http://localhost/api/v1/traces"));
  assert.equal(unauthTraces.status, 401);

  const authTraces = await tracesGet(
    new Request("http://localhost/api/v1/traces?limit=2", {
      headers: { authorization: `Bearer ${secret}` },
    }),
  );
  assert.equal(authTraces.status, 200);
  const page = (await authTraces.json()) as { object: string; data: unknown[]; next_cursor: unknown };
  assert.equal(page.object, "list");
  assert.equal(page.data.length, 2);
});

test("circuit breaker opens after repeated 5xx failures and fast-rejects with 503", { skip }, async () => {
  upstreamBreakers.reset();
  // Trip breaker (threshold = 5): one direct call may already hit upstream, call 5 times.
  for (let i = 0; i < 5; i += 1) {
    const r = await chatPost(
      new Request("http://localhost/api/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${secret}`,
          "content-type": "application/json",
          "x-cortexgate-provider": "deepaicode",
        },
        body: JSON.stringify({
          model: "openai/gpt-5",
          messages: [{ role: "user", content: `trip ${i}` }],
          stream: false,
        }),
      }),
    );
    cleanupTraceIds.push(r.headers.get("x-cortexgate-trace-id") ?? "");
    assert.equal(r.status, 502);
  }

  const callsWhenOpen = deepaiCalls;
  const fastFail = await chatPost(
    new Request("http://localhost/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        "x-cortexgate-provider": "deepaicode",
      },
      body: JSON.stringify({
        model: "openai/gpt-5",
        messages: [{ role: "user", content: "blocked by open breaker" }],
        stream: false,
      }),
    }),
  );
  assert.equal(fastFail.status, 503);
  const errJson = (await fastFail.json()) as { error: { type: string } };
  assert.equal(errJson.error.type, "circuit_open");
  assert.equal(deepaiCalls, callsWhenOpen);
  upstreamBreakers.reset();
});

test("gateway enforces 429 rate_limit_exceeded with Retry-After when key bucket empties", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  await db
    .insert(rateLimits)
    .values({ bucketKey: `gw:key:${keyId}`, tokens: 0, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: rateLimits.bucketKey,
      set: { tokens: 0, updatedAt: new Date() },
    });

  const limited = await chatPost(
    new Request("http://localhost/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        "x-cortexgate-provider": "cline",
      },
      body: JSON.stringify({
        model: "anthropic/claude-3.7-sonnet",
        messages: [{ role: "user", content: "should be rate limited" }],
        stream: false,
      }),
    }),
  );

  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  const json = (await limited.json()) as { error: { type: string } };
  assert.equal(json.error.type, "rate_limit_exceeded");
});
