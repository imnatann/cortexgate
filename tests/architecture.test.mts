import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, hashPasswordAsync, verifyPassword, verifyPasswordAsync } from "../lib/auth.ts";
import { TtlCache } from "../lib/cache.ts";
import { CircuitBreakerRegistry, jitteredBackoffMs } from "../lib/circuit-breaker.ts";
import {
  getGoldenSignalsSnapshot,
  percentile,
  recordGatewayOutcome,
  recordLatency,
  renderPrometheusMetrics,
  resetObservability,
  sanitizeLogFields,
} from "../lib/observability.ts";
import { MemoryTokenBucket } from "../lib/rate-limit.ts";
import { pgError } from "../lib/db/errors.ts";

test("TtlCache coalesces concurrent misses, respects TTL, and evicts LRU entries", async () => {
  const cache = new TtlCache<string>(500, 2);
  let loads = 0;
  const loader = async () => {
    loads += 1;
    await new Promise((r) => setTimeout(r, 15));
    return "value-a";
  };

  // 8 concurrent misses coalesce into one underlying load (thundering herd protection).
  const results = await Promise.all(
    Array.from({ length: 8 }, () => cache.getOrLoad("k1", loader)),
  );
  assert.equal(loads, 1);
  assert.ok(results.every((v) => v === "value-a"));

  // LRU eviction when maxEntries = 2.
  cache.set("a", "1", 5_000, 100);
  cache.set("b", "2", 5_000, 100);
  // Touch "a" so "b" becomes least recently used.
  assert.equal(cache.get("a", 110), "1");
  cache.set("c", "3", 5_000, 120);
  assert.equal(cache.get("b", 125), undefined);
  assert.equal(cache.get("a", 125), "1");
  assert.equal(cache.get("c", 125), "3");

  // Expired TTL entry returns undefined.
  cache.set("temp", "gone", 50, 1_000);
  assert.equal(cache.get("temp", 1_040), "gone");
  assert.equal(cache.get("temp", 1_060), undefined);
});

test("MemoryTokenBucket enforces burst capacity, refills over time, and computes Retry-After", () => {
  const bucket = new MemoryTokenBucket();
  const key = "ip:1.2.3.4";

  assert.equal(bucket.consume(key, 3, 1, 1, 1_000).allowed, true);
  assert.equal(bucket.consume(key, 3, 1, 1, 1_000).allowed, true);
  const third = bucket.consume(key, 3, 1, 1, 1_000);
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);

  const denied = bucket.consume(key, 3, 1, 1, 1_000);
  assert.equal(denied.allowed, false);
  assert.equal(denied.retryAfterSec, 1);

  // After 2 seconds at refillPerSec = 1, 2 tokens are refilled.
  const refilled = bucket.consume(key, 3, 1, 1, 3_000);
  assert.equal(refilled.allowed, true);
  assert.equal(refilled.remaining, 1);
});

test("CircuitBreakerRegistry transitions closed -> open -> half_open -> closed cleanly", () => {
  const breakers = new CircuitBreakerRegistry({ failureThreshold: 3, cooldownMs: 1_000 });
  assert.equal(breakers.canPass("cline", 100), true);
  assert.equal(breakers.recordFailure("cline", "502", 100), "closed");
  assert.equal(breakers.recordFailure("cline", "502", 200), "closed");
  assert.equal(breakers.recordFailure("cline", "502", 300), "open");

  // Rejects while cooldown window has not elapsed.
  assert.equal(breakers.canPass("cline", 800), false);

  // Enters half_open after cooldown and admits strictly one concurrent probe.
  assert.equal(breakers.canPass("cline", 1_400), true);
  assert.equal(breakers.stateOf("cline", 1_400), "half_open");
  assert.equal(breakers.canPass("cline", 1_401), false);

  // Probe success closes circuit; probe failure re-opens immediately.
  breakers.recordSuccess("cline");
  assert.equal(breakers.stateOf("cline", 1_450), "closed");
  assert.equal(breakers.canPass("cline", 1_450), true);

  // Jittered backoff stays within bounded [10, cap].
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const delay = jitteredBackoffMs(attempt, 100, 1_500);
    assert.ok(delay >= 10 && delay <= 1_500);
  }
});

test("Observability tracks P99 latencies, Golden Signals, Prometheus output, and redacts zero-retention fields", () => {
  resetObservability();
  for (let i = 1; i <= 100; i += 1) {
    recordLatency("gateway_total_ms", i);
  }
  recordGatewayOutcome({ status: 200 });
  recordGatewayOutcome({ status: 429 });
  recordGatewayOutcome({ status: 503, circuitOpen: true, failover: true });

  const snap = getGoldenSignalsSnapshot();
  assert.equal(snap.latencyMs.gatewayTotal.p50, 50);
  assert.equal(snap.latencyMs.gatewayTotal.p95, 95);
  assert.equal(snap.latencyMs.gatewayTotal.p99, 99);
  assert.equal(snap.traffic.ok2xx, 1);
  assert.equal(snap.traffic.err4xx, 1);
  assert.equal(snap.traffic.err5xx, 1);
  assert.equal(snap.traffic.rateLimited429, 1);
  assert.equal(snap.traffic.failovers, 1);
  assert.equal(snap.traffic.circuitOpenRejects, 1);

  assert.equal(percentile([], 99), 0);

  const prom = renderPrometheusMetrics({ dbPoolTotal: 4, pendingJobs: 2, dlqJobs: 1, openCircuits: 1 });
  assert.ok(prom.includes('cortexgate_gateway_latency_ms{quantile="0.99"} 99'));
  assert.ok(prom.includes("cortexgate_queue_dlq 1"));

  const safe = sanitizeLogFields({
    requestId: "req_1",
    prompt: "secret user prompt",
    content: "assistant response",
    authorization: "Bearer sk-123",
    credential: "tok",
    status: 200,
  });
  assert.deepEqual(safe, { requestId: "req_1", status: 200 });
});

test("hashPasswordAsync and verifyPasswordAsync interoperability with sync scrypt hashes", async () => {
  const asyncHash = await hashPasswordAsync("super-secret-pass");
  assert.equal(await verifyPasswordAsync("super-secret-pass", asyncHash), true);
  assert.equal(await verifyPasswordAsync("wrong-pass", asyncHash), false);
  assert.equal(verifyPassword("super-secret-pass", asyncHash), true);

  const syncHash = hashPassword("another-secret-pw");
  assert.equal(await verifyPasswordAsync("another-secret-pw", syncHash), true);
});

test("pgError unwraps drizzle query errors so duplicate-key handling still matches", () => {
  const pg = Object.assign(new Error("duplicate key"), {
    code: "23505",
    constraint: "console_users_email_idx",
  });
  const wrapped = Object.assign(new Error("Failed query: insert into ..."), {
    query: "insert into console_users ...",
    params: [],
    cause: pg,
  });

  assert.deepEqual(pgError(wrapped), {
    code: "23505",
    constraint: "console_users_email_idx",
  });
  assert.equal(pgError(pg).constraint, "console_users_email_idx");
  // A plain server error and a non-error value carry no Postgres code.
  assert.deepEqual(pgError(new Error("boom")), {});
  assert.deepEqual(pgError(undefined), {});
  // A cyclic cause chain must not spin.
  const cyclic: { code?: string; cause?: unknown } = {};
  cyclic.cause = cyclic;
  assert.deepEqual(pgError(cyclic), {});
});
