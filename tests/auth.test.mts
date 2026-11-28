import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  readSession,
  signSession,
  validateCredentials,
  verifyPassword,
} from "../lib/auth.ts";

process.env.CORTEXGATE_SESSION_SECRET = "test-session-secret";

test("hashPassword round-trips through verifyPassword", () => {
  const stored = hashPassword("cortexgate-demo");
  assert.match(stored, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.equal(verifyPassword("cortexgate-demo", stored), true);
  assert.equal(verifyPassword("cortexgate-dem0", stored), false);
  // Same password, different salt: never a shared hash.
  assert.notEqual(hashPassword("cortexgate-demo"), stored);
});

test("verifyPassword rejects a malformed stored value instead of throwing", () => {
  assert.equal(verifyPassword("x", ""), false);
  assert.equal(verifyPassword("x", "plaintext"), false);
  assert.equal(verifyPassword("x", "scrypt$only-salt"), false);
});

test("a session round-trips and a tampered token is rejected", () => {
  const token = signSession({ userId: "usr_demo", email: "demo@cortexgate.ai" });
  assert.deepEqual(readSession(token), {
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
  });

  // Base64 padding bits make a last-character flip a no-op, so tamper with the leading MAC byte.
  const [version, payload, signature] = token.split(".");
  const flippedMac = `${version}.${payload}.${(signature![0] === "A" ? "B" : "A") + signature!.slice(1)}`;
  assert.equal(readSession(flippedMac), null);
  assert.equal(readSession(`${version}.${payload}X.${signature}`), null);
  assert.equal(readSession(undefined), null);
  assert.equal(readSession("v2.abc.def"), null);
  assert.equal(readSession("v1.not-base64.not-a-mac"), null);
});

test("an expired session reads as null", () => {
  const realNow = Date.now;
  const token = signSession({ userId: "usr_demo", email: "demo@cortexgate.ai" });
  try {
    Date.now = () => realNow() + 8 * 24 * 60 * 60 * 1000;
    assert.equal(readSession(token), null);
  } finally {
    Date.now = realNow;
  }
});

test("signing without a configured secret fails closed", () => {
  const saved = process.env.CORTEXGATE_SESSION_SECRET;
  const savedFallback = process.env.CORTEXGATE_SECRET;
  delete process.env.CORTEXGATE_SESSION_SECRET;
  delete process.env.CORTEXGATE_SECRET;
  try {
    assert.throws(() => signSession({ userId: "u", email: "a@b.co" }), {
      message:
        "Set CORTEXGATE_SESSION_SECRET (or CORTEXGATE_SECRET) to enable console sign-in.",
    });
  } finally {
    process.env.CORTEXGATE_SESSION_SECRET = saved;
    if (savedFallback !== undefined) process.env.CORTEXGATE_SECRET = savedFallback;
  }
});

test("validateCredentials returns the form's messages verbatim", () => {
  assert.deepEqual(validateCredentials("", ""), {
    email: "Enter the email address for your workspace.",
    password: "Enter a password of at least 8 characters.",
  });
  assert.deepEqual(validateCredentials("demo", "short"), {
    email: "Use a full address, like you@company.com.",
    password: "Use at least 8 characters.",
  });
  assert.deepEqual(validateCredentials("demo@cortexgate.ai", "cortexgate-demo"), {});
});
