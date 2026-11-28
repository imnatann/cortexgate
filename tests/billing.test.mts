import test from "node:test";
import assert from "node:assert/strict";
import { resolvePrice, costMicros } from "../lib/providers/billing.ts";

const rates = {
  poolInMicros: 500_000,
  poolOutMicros: 1_000_000,
  listInMicros: 660_000,
  listOutMicros: 3_300_000,
};

test("ask price is list discounted by askPct", () => {
  assert.deepEqual(resolvePrice({ ...rates, askPct: 50 }), {
    inMicros: 330_000,
    outMicros: 1_650_000,
    askPct: 50,
    source: "ask",
  });
});

test("null askPct falls back to pool rates", () => {
  assert.deepEqual(resolvePrice({ ...rates, askPct: null }), {
    inMicros: 500_000,
    outMicros: 1_000_000,
    askPct: null,
    source: "pool",
  });
});

test("a zero list rate falls back to pool", () => {
  assert.deepEqual(resolvePrice({ ...rates, listInMicros: 0, askPct: 50 }), {
    inMicros: 500_000,
    outMicros: 1_000_000,
    askPct: null,
    source: "pool",
  });
});

test("askPct outside 0-99.9 falls back to pool", () => {
  for (const askPct of [-1, 100, 99.95]) {
    assert.deepEqual(resolvePrice({ ...rates, askPct }), {
      inMicros: 500_000,
      outMicros: 1_000_000,
      askPct: null,
      source: "pool",
    });
  }
});

test("costMicros matches the hand-computed charge", () => {
  const price = resolvePrice({ ...rates, askPct: 0 });
  // (10 × 660000 + 41 × 3300000) / 1e6 = 141.9 → 142
  assert.equal(costMicros(price, 10, 41), 142);
});
