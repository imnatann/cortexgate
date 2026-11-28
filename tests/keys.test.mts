import test from "node:test";
import assert from "node:assert/strict";
import { hashKey, displayPrefix, newKeySecret, demoSecret } from "../lib/db/keys.ts";

test("hashKey is deterministic and 64 lowercase hex characters", () => {
  const first = hashKey("sk-cg-secret");
  assert.equal(hashKey("sk-cg-secret"), first);
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.notEqual(hashKey("sk-cg-other"), first);
});

test("displayPrefix keeps the first 10 and last 4 characters", () => {
  const secret = "sk-cg-1234567890abcdef";
  assert.equal(displayPrefix(secret), "sk-cg-1234...cdef");
});

test("newKeySecret starts with sk-cg- and differs across calls", () => {
  const first = newKeySecret();
  const second = newKeySecret();
  assert.ok(first.startsWith("sk-cg-"));
  assert.ok(second.startsWith("sk-cg-"));
  assert.notEqual(first, second);
});

test("demoSecret derives the seeded key secret", () => {
  assert.equal(demoSecret("key_prod"), "sk-cg-demo-key-prod");
});
