import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { eq, inArray } from "drizzle-orm";
import { displayPrefix, hashKey, releaseQuotaReservation, reserveQuota } from "../../lib/db/keys.ts";
import { getDb, listAnnouncements, listLiveAnnouncements, queryTracesCursor } from "../../lib/db/queries.ts";
import {
  announcements,
  apiKeys,
  backgroundJobs,
  gatewayAccounts,
  gatewayProviders,
  ledgerEntries,
  providerSlots,
  rateLimits,
  traces,
} from "../../lib/db/schema.ts";
import { seal } from "../../lib/crypto.ts";
import { acquireDistributed } from "../../lib/providers/concurrency.ts";
import { getProvider } from "../../lib/providers/registry.ts";
import { resolveConfig } from "../../lib/providers/settings.ts";
import { drainPendingJobs, enqueueJob, queueStats } from "../../lib/queue.ts";
import { consumeRateLimit } from "../../lib/rate-limit.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

after(async () => {
  await getDb()?.$client.end();
});

test("consumeRateLimit enforces distributed token bucket limits in Postgres", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const bucketKey = `test:rl:${randomUUID()}`;
  try {
    const outcomes = await Promise.all([
      consumeRateLimit(db, bucketKey, 2, 0.01),
      consumeRateLimit(db, bucketKey, 2, 0.01),
      consumeRateLimit(db, bucketKey, 2, 0.01),
      consumeRateLimit(db, bucketKey, 2, 0.01),
    ]);
    const allowedCount = outcomes.filter((o) => o.allowed).length;
    const deniedCount = outcomes.filter((o) => !o.allowed).length;
    assert.equal(allowedCount, 2);
    assert.equal(deniedCount, 2);
    assert.ok(outcomes.some((o) => !o.allowed && o.retryAfterSec >= 1));
  } finally {
    await db.delete(rateLimits).where(eq(rateLimits.bucketKey, bucketKey));
  }
});

test("acquireDistributed enforces concurrency ceiling and evicts expired TTL leases", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const providerId = `test_prov_${randomUUID().slice(0, 8)}`;

  try {
    // Seed an already-expired slot to verify stale crash leases are evicted automatically.
    await db.insert(providerSlots).values({
      id: `slot_expired_${randomUUID().slice(0, 8)}`,
      providerId,
      expiresAt: new Date(Date.now() - 10_000),
    });

    const releases = await Promise.all([
      acquireDistributed(db, providerId, 2, 30_000),
      acquireDistributed(db, providerId, 2, 30_000),
      acquireDistributed(db, providerId, 2, 30_000),
    ]);

    const granted = releases.filter((fn): fn is () => Promise<void> => fn !== null);
    assert.equal(granted.length, 2);
    assert.equal(releases.filter((fn) => fn === null).length, 1);

    await granted[0]!();
    await granted[0]!(); // Idempotent release check.

    const slotAgain = await acquireDistributed(db, providerId, 2, 30_000);
    assert.ok(slotAgain !== null);
    await slotAgain();
    await granted[1]!();
  } finally {
    await db.delete(providerSlots).where(eq(providerSlots.providerId, providerId));
  }
});

test("reserveQuota prevents parallel API key spend overshoot above capMicros", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const keyId = `key_quota_${randomUUID().slice(0, 10)}`;
  const secret = `sk-cg-${randomUUID()}`;

  try {
    await db.insert(apiKeys).values({
      id: keyId,
      name: "Quota race test",
      prefix: displayPrefix(secret),
      keyHash: hashKey(secret),
      allowedRoutes: ["All models"],
      spendMicros: 400,
      reservedMicros: 0,
      capMicros: 1_000,
      lastUsed: "never",
      zeroRetention: true,
      createdAt: "2026-11-29",
    });

    // Remaining cap is 600 micros; 4 concurrent reservations of 300 micros must grant only 2.
    const results = await Promise.all([
      reserveQuota(db, keyId, 300),
      reserveQuota(db, keyId, 300),
      reserveQuota(db, keyId, 300),
      reserveQuota(db, keyId, 300),
    ]);
    assert.equal(results.filter(Boolean).length, 2);

    await releaseQuotaReservation(db, keyId, 300);
    assert.equal(await reserveQuota(db, keyId, 300), true);
  } finally {
    await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
  }
});

test("queryTracesCursor paginates traces with stable keyset cursors and indexed filters", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const tag = randomUUID().slice(0, 6);
  const baseTime = Date.now();
  const insertedIds = [`tr_c1_${tag}`, `tr_c2_${tag}`, `tr_c3_${tag}`];

  try {
    for (let i = 0; i < 3; i += 1) {
      await db.insert(traces).values({
        id: insertedIds[i]!,
        time: "12:00:00",
        recordedAt: new Date(baseTime + (i + 1) * 1000 + 365 * 24 * 3600 * 1000),
        route: `route-${tag}`,
        modelId: "openai/gpt-5",
        pop: "SGP-01",
        ttftMs: 90,
        tokensIn: 10,
        tokensOut: 20,
        costMicros: 100,
        status: "200 OK",
        reasoningTokens: 0,
        askPct: 88,
      });
    }

    const page1 = await queryTracesCursor({ limit: 2, pop: "SGP-01", status: "200 OK" });
    assert.equal(page1.items.length, 2);
    assert.ok(page1.nextCursor !== null);
    assert.equal(page1.items[0]?.id, insertedIds[2]);
    assert.equal(page1.items[1]?.id, insertedIds[1]);

    const page2 = await queryTracesCursor({
      limit: 2,
      pop: "SGP-01",
      status: "200 OK",
      cursor: page1.nextCursor,
    });
    assert.ok(page2.items.length >= 1);
    assert.equal(page2.items[0]?.id, insertedIds[0]);
  } finally {
    for (const id of insertedIds) {
      await db.delete(traces).where(eq(traces.id, id));
    }
  }
});

test("backgroundJobs outbox deduplicates deterministic IDs, retries with backoff, and quarantines into DLQ", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const okId = `job_ok_${randomUUID().slice(0, 8)}`;
  const failId = `job_dlq_${randomUUID().slice(0, 8)}`;
  let runs = 0;

  try {
    // Same deterministic ID enqueued twice must insert only once.
    await enqueueJob(db, { id: okId, topic: "test.ok", payload: { n: 1 }, maxAttempts: 2 });
    await enqueueJob(db, { id: okId, topic: "test.ok", payload: { n: 1 }, maxAttempts: 2 });
    await enqueueJob(db, { id: failId, topic: "test.fail", payload: {}, maxAttempts: 1 });

    const statsBefore = await queueStats(db);
    assert.ok(statsBefore.pending >= 2);

    const summary = await drainPendingJobs(
      db,
      {
        "test.ok": async () => {
          runs += 1;
        },
        "test.fail": async () => {
          throw new Error("persistent downstream failure");
        },
      },
      10,
    );

    assert.ok(summary.completed >= 1);
    assert.ok(summary.deadLettered >= 1);
    assert.equal(runs, 1);

    const [okRow] = await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, okId));
    const [dlqRow] = await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, failId));
    assert.equal(okRow?.status, "completed");
    assert.equal(dlqRow?.status, "dlq");
    assert.ok(dlqRow?.lastError?.includes("persistent downstream failure"));
  } finally {
    await db.delete(backgroundJobs).where(eq(backgroundJobs.id, okId));
    await db.delete(backgroundJobs).where(eq(backgroundJobs.id, failId));
  }
});

test("resolveConfig deduplicates concurrent OAuth refreshes via single-flight + advisory lock", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const accountId = `acct_sf_${randomUUID().slice(0, 8)}`;
  const providerId = "deepaicode";
  const [snapshot] = await db
    .select()
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, providerId));
  assert.ok(snapshot);

  let upstreamCalls = 0;
  const server: Server = createServer((_req, res) => {
    upstreamCalls += 1;
    setTimeout(() => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          accessToken: "singleflight-fresh-token",
          refreshToken: "rot-refresh-2",
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
        }),
      );
    }, 30);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");

  try {
    await db
      .update(gatewayProviders)
      .set({ baseUrl: `http://127.0.0.1:${addr.port}` })
      .where(eq(gatewayProviders.id, providerId));
    await db.insert(gatewayAccounts).values({
      id: accountId,
      providerId,
      label: "Concurrent OAuth",
      credential: seal("expired-token"),
      refreshToken: seal("rot-refresh-1"),
      expiresAt: new Date(Date.now() - 60_000),
      status: "enabled",
      plan: "OAuth",
      usageNote: "-",
      earningsMicros: 0,
      lastChecked: "-",
      createdAt: "2026-11-29",
    });

    const adapter = getProvider(providerId)!;
    const results = await Promise.all(
      Array.from({ length: 6 }, () => resolveConfig(adapter)),
    );

    assert.equal(upstreamCalls, 1);
    assert.ok(results.every((r) => r.config.apiKey === "singleflight-fresh-token"));
  } finally {
    await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, accountId));
    await db
      .update(gatewayProviders)
      .set({ baseUrl: snapshot.baseUrl })
      .where(eq(gatewayProviders.id, providerId));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("ledger_entries unique idempotency index prevents duplicate credits", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const idemKey = `dep_idem_${randomUUID()}`;
  const ledId1 = `led_t1_${randomUUID().slice(0, 8)}`;
  const ledId2 = `led_t2_${randomUUID().slice(0, 8)}`;

  try {
    await db.insert(ledgerEntries).values({
      id: ledId1,
      date: "2026-11-29 10:00",
      type: "DEPOSIT",
      rail: "USDC SOL",
      reference: "ref-1",
      txHash: "0x1",
      tokens: 0,
      amountMicros: 25_000_000,
      balanceAfterMicros: 25_000_000,
      idempotencyKey: idemKey,
    });

    await assert.rejects(
      db.insert(ledgerEntries).values({
        id: ledId2,
        date: "2026-11-29 10:00",
        type: "DEPOSIT",
        rail: "USDC SOL",
        reference: "ref-2",
        txHash: "0x2",
        tokens: 0,
        amountMicros: 25_000_000,
        balanceAfterMicros: 50_000_000,
        idempotencyKey: idemKey,
      }),
    );
  } finally {
    await db.delete(ledgerEntries).where(eq(ledgerEntries.id, ledId1));
    await db.delete(ledgerEntries).where(eq(ledgerEntries.id, ledId2));
  }
});

test("listLiveAnnouncements serves only the active window, highest priority first", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const stamp = randomUUID().slice(0, 8);
  const ids = {
    live: `ann_live_${stamp}`,
    draft: `ann_draft_${stamp}`,
    future: `ann_future_${stamp}`,
    past: `ann_past_${stamp}`,
  };
  const now = Date.now();

  try {
    await db.insert(announcements).values([
      { id: ids.live, title: "Live", body: "b", tone: "info", priority: 3, active: true },
      { id: ids.draft, title: "Draft", body: "b", tone: "info", priority: 9, active: false },
      {
        id: ids.future,
        title: "Future",
        body: "b",
        tone: "info",
        priority: 8,
        active: true,
        startsAt: new Date(now + 3_600_000),
      },
      {
        id: ids.past,
        title: "Past",
        body: "b",
        tone: "info",
        priority: 7,
        active: true,
        endsAt: new Date(now - 60_000),
      },
    ]);

    const live = await listLiveAnnouncements();
    const liveIds = live.map((item) => item.id);
    assert.ok(liveIds.includes(ids.live));
    for (const hidden of [ids.draft, ids.future, ids.past]) {
      assert.ok(!liveIds.includes(hidden), `${hidden} must not be served`);
    }
    // Highest priority first, and the ordering holds across the whole result.
    const priorities = live.map((item) => item.priority);
    assert.deepEqual(priorities, [...priorities].sort((a, b) => b - a));

    // The admin list keeps drafts, so an operator can still see and edit them.
    const all = await listAnnouncements();
    const allIds = all.map((item) => item.id);
    for (const id of Object.values(ids)) assert.ok(allIds.includes(id), `${id} must be listed`);
  } finally {
    await db.delete(announcements).where(inArray(announcements.id, Object.values(ids)));
  }
});
