import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  hashPassword,
  readSession,
  signSession,
  validateCredentials,
  verifyPassword,
} from "../lib/auth.ts";
import { getCurrentSession } from "../lib/auth-guard.ts";
import { config as proxyConfig, proxy } from "../proxy.ts";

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

test("a session round-trips for both admin and user roles and a tampered token is rejected", () => {
  const userToken = signSession({
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
    role: "user",
  });
  assert.deepEqual(readSession(userToken), {
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
    role: "user",
  });

  const adminToken = signSession({
    userId: "usr_admin",
    email: "admin@cortexgate.ai",
    role: "admin",
  });
  assert.deepEqual(readSession(adminToken), {
    userId: "usr_admin",
    email: "admin@cortexgate.ai",
    role: "admin",
  });

  // Omitting role defaults to "user", and a legacy token without claim `r` defaults to "user".
  const defaultRoleToken = signSession({ userId: "usr_demo", email: "demo@cortexgate.ai" });
  assert.deepEqual(readSession(defaultRoleToken), {
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
    role: "user",
  });

  const legacyPayload = Buffer.from(
    JSON.stringify({
      u: "usr_legacy",
      e: "legacy@cortexgate.ai",
      x: Date.now() + 60_000,
    }),
  ).toString("base64url");
  const legacyKey = createHash("sha256").update("test-session-secret").digest();
  const legacyMac = createHmac("sha256", legacyKey)
    .update(`v1.${legacyPayload}`)
    .digest("base64url");
  assert.deepEqual(readSession(`v1.${legacyPayload}.${legacyMac}`), {
    userId: "usr_legacy",
    email: "legacy@cortexgate.ai",
    role: "user",
  });

  // Base64 padding bits make a last-character flip a no-op, so tamper with the leading MAC byte.
  const [version, payload, signature] = userToken.split(".");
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

test("proxy enforces authentication and admin-only route guards", () => {
  for (const required of [
    "/tickets/:path*",
    "/admin/:path*",
    "/providers/:path*",
    "/publisher/:path*",
  ]) {
    assert.ok(proxyConfig.matcher.includes(required), `missing matcher ${required}`);
  }

  const unauthRes = proxy(new NextRequest("http://localhost:3000/tickets"));
  assert.equal(unauthRes.status, 307);
  assert.equal(unauthRes.headers.get("location"), "http://localhost:3000/auth?next=%2Ftickets");

  const userToken = signSession({ userId: "usr_demo", email: "demo@cortexgate.ai", role: "user" });
  const adminToken = signSession({ userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" });

  for (const path of ["/admin", "/admin/users", "/providers", "/publisher"]) {
    const req = new NextRequest(`http://localhost:3000${path}`, {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(userToken)}` },
    });
    const res = proxy(req);
    assert.equal(res.status, 307, `expected redirect for non-admin on ${path}`);
    assert.equal(
      res.headers.get("location"),
      "http://localhost:3000/dashboard?denied=admin",
    );

    const adminReq = new NextRequest(`http://localhost:3000${path}`, {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(adminToken)}` },
    });
    const adminRes = proxy(adminReq);
    assert.equal(adminRes.status, 200, `expected allow for admin on ${path}`);
  }

  const userTickets = proxy(
    new NextRequest("http://localhost:3000/tickets", {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(userToken)}` },
    }),
  );
  assert.equal(userTickets.status, 200);
});

test("getCurrentSession returns null safely outside a request scope", async () => {
  assert.equal(await getCurrentSession(), null);
});
