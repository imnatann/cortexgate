import test from "node:test";
import assert from "node:assert/strict";
import { acquire, inFlight, resetLimiter } from "../lib/providers/concurrency.ts";

test("acquire returns a release under the limit and null at it", () => {
  resetLimiter();
  const first = acquire("alpha", 2);
  const second = acquire("alpha", 2);
  assert.equal(typeof first, "function");
  assert.equal(typeof second, "function");
  assert.equal(inFlight("alpha"), 2);
  assert.equal(acquire("alpha", 2), null);
});

test("release frees exactly one slot and is idempotent", () => {
  resetLimiter();
  const release = acquire("beta", 1);
  assert.equal(typeof release, "function");
  release!();
  release!();
  assert.equal(inFlight("beta"), 0);
  const again = acquire("beta", 1);
  assert.equal(typeof again, "function");
  assert.equal(inFlight("beta"), 1);
});

test("resetLimiter clears all state", () => {
  resetLimiter();
  acquire("gamma", 1);
  acquire("delta", 1);
  resetLimiter();
  assert.equal(inFlight("gamma"), 0);
  assert.equal(inFlight("delta"), 0);
});

test("a limit of 0 behaves as 1", () => {
  resetLimiter();
  const release = acquire("epsilon", 0);
  assert.equal(typeof release, "function");
  assert.equal(inFlight("epsilon"), 1);
  assert.equal(acquire("epsilon", 0), null);
});
