import { withRequestCookies } from "./helpers/als-shim.mts";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { Agent, ProxyAgent, type Dispatcher } from "undici";
import { SESSION_COOKIE, readSession, signSession } from "../lib/auth.ts";
import { seal } from "../lib/crypto.ts";
import { maskProxyUrl } from "../lib/db/map.ts";
import { getDb } from "../lib/db/queries.ts";
import {
  getEgressDispatcher,
  invalidateEgressDispatcher,
  validatedProxyUrl,
} from "../lib/providers/egress.ts";
import { proxy } from "../proxy.ts";

process.env.CORTEXGATE_SESSION_SECRET ??= "test-session-secret";
process.env.CORTEXGATE_SECRET ??= "test-encryption-secret";

const createdDispatchers = new Set<Dispatcher>();

after(async () => {
  invalidateEgressDispatcher();
  for (const dispatcher of createdDispatchers) {
    await dispatcher.close().catch(() => undefined);
  }
  createdDispatchers.clear();
  await getDb()?.$client.end();
});

test("admin and user session tokens preserve role claim and reject payload tampering", async () => {
  const adminToken = signSession({
    userId: "usr_admin",
    email: "admin@cortexgate.ai",
    role: "admin",
  });
  const userToken = signSession({
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
    role: "user",
  });

  assert.deepEqual(readSession(adminToken), {
    userId: "usr_admin",
    email: "admin@cortexgate.ai",
    role: "admin",
  });
  assert.deepEqual(readSession(userToken), {
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
    role: "user",
  });

  // Escalating claim `r` inside payload without re-signing must fail HMAC verification.
  const [, rawPayload, sig] = userToken.split(".");
  const parsed = JSON.parse(Buffer.from(rawPayload!, "base64url").toString("utf8")) as {
    u: string;
    e: string;
    r: string;
    x: number;
  };
  const escalatedPayload = Buffer.from(JSON.stringify({ ...parsed, r: "admin" })).toString(
    "base64url",
  );
  assert.equal(readSession(`v1.${escalatedPayload}.${sig}`), null);

  // Proxy enforces role boundaries on /admin, /providers, /publisher and allows /tickets for users.
  const deniedAdmin = proxy(
    new NextRequest("http://localhost:3000/admin", {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(userToken)}` },
    }),
  );
  assert.equal(deniedAdmin.status, 307);
  assert.equal(deniedAdmin.headers.get("location"), "http://localhost:3000/dashboard?denied=admin");

  const allowedAdmin = proxy(
    new NextRequest("http://localhost:3000/providers", {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(adminToken)}` },
    }),
  );
  assert.equal(allowedAdmin.status, 200);

  // /api/admin/metrics enforces 401 unauth, 403 non-admin, and 200 admin with no-store.
  const { GET: getMetrics } = await import("../app/api/admin/metrics/route.ts");
  const unauthRes = await getMetrics(new Request("http://localhost:3000/api/admin/metrics"));
  assert.equal(unauthRes.status, 401);
  assert.equal(unauthRes.headers.get("cache-control"), "no-store");

  const userRes = await getMetrics(
    new Request("http://localhost:3000/api/admin/metrics", {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(userToken)}` },
    }),
  );
  assert.equal(userRes.status, 403);

  const adminRes = await getMetrics(
    new Request("http://localhost:3000/api/admin/metrics", {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(adminToken)}` },
    }),
  );
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers.get("cache-control"), "no-store");
  const snapshot = (await adminRes.json()) as {
    process: { nodeVersion: string; rssMb: number };
    system: { cpus: number };
    gateway: { circuits: Record<string, unknown> };
  };
  assert.equal(snapshot.process.nodeVersion, process.version);
  assert.ok(snapshot.process.rssMb > 0);
  assert.ok(snapshot.system.cpus >= 1);
  assert.ok("codex" in snapshot.gateway.circuits);
});

test("validatedProxyUrl blocks cloud metadata, link-local, and non-http protocols while handling loopback rules", () => {
  assert.throws(() => validatedProxyUrl("   "), /Proxy URL is required/);
  assert.throws(() => validatedProxyUrl("not-a-url"), /not a valid URL/);
  assert.throws(() => validatedProxyUrl("socks5://203.0.113.11:1080"), /http:\/\/ or https:\/\//);
  assert.throws(() => validatedProxyUrl("ftp://203.0.113.11:21"), /http:\/\/ or https:\/\//);

  const blockedMetadataUrls = [
    "http://169.254.169.254/latest/meta-data/",
    "http://169.254.0.1:8080",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://metadata:8080",
    "http://[fe80::1]:8080",
    "http://[fd00:ec2::254]:80",
    "http://0.0.0.0:8080",
  ];
  for (const url of blockedMetadataUrls) {
    assert.throws(
      () => validatedProxyUrl(url, { allowLoopback: true }),
      /Blocked internal metadata\/link-local proxy host/,
      `expected metadata URL to remain blocked even with allowLoopback: ${url}`,
    );
  }

  // Loopback is blocked by default when env flags are absent.
  const prevEgressFlag = process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY;
  const prevProxyFlag = process.env.CORTEXGATE_ALLOW_LOCAL_PROXY;
  delete process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY;
  delete process.env.CORTEXGATE_ALLOW_LOCAL_PROXY;
  try {
    for (const loopbackUrl of [
      "http://127.0.0.1:8888",
      "http://localhost:8888",
      "http://[::1]:8888",
    ]) {
      assert.throws(() => validatedProxyUrl(loopbackUrl), /Loopback proxy host/);
      assert.equal(validatedProxyUrl(loopbackUrl, { allowLoopback: true }), loopbackUrl);
    }

    process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY = "1";
    assert.equal(validatedProxyUrl("http://127.0.0.1:9090/"), "http://127.0.0.1:9090");
  } finally {
    if (prevEgressFlag === undefined) delete process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY;
    else process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY = prevEgressFlag;
    if (prevProxyFlag === undefined) delete process.env.CORTEXGATE_ALLOW_LOCAL_PROXY;
    else process.env.CORTEXGATE_ALLOW_LOCAL_PROXY = prevProxyFlag;
  }

  assert.equal(
    validatedProxyUrl("https://proxyuser:secretpass@203.0.113.11:8443/"),
    "https://proxyuser:secretpass@203.0.113.11:8443",
  );

  // maskProxyUrl hides credentials even on sealed strings.
  const sealed = seal("http://sgp01:top-secret-pw@203.0.113.11:8080");
  const masked = maskProxyUrl(sealed);
  assert.equal(masked, "http://***@203.0.113.11:8080");
  assert.ok(!masked?.includes("top-secret-pw"));
});

test("getEgressDispatcher builds cached ProxyAgent and local_interface Agent dispatchers and invalidates cleanly", () => {
  invalidateEgressDispatcher();

  assert.equal(getEgressDispatcher(null), undefined);
  assert.equal(
    getEgressDispatcher({
      id: "ip_missing_proxy",
      mode: "proxy_url",
      ipAddress: "203.0.113.10",
      proxyUrl: "   ",
    }),
    undefined,
  );
  assert.equal(
    getEgressDispatcher({
      id: "ip_missing_nic",
      mode: "local_interface",
      ipAddress: "  ",
      proxyUrl: null,
    }),
    undefined,
  );

  const sealedProxy = seal("http://pxuser:pxpass@203.0.113.20:8080");
  const proxyDispatcher1 = getEgressDispatcher({
    id: "ip_proxy_test",
    mode: "proxy_url",
    ipAddress: "203.0.113.20",
    proxyUrl: sealedProxy,
  });
  assert.ok(proxyDispatcher1 instanceof ProxyAgent);
  createdDispatchers.add(proxyDispatcher1);

  // Identical config reuses cached dispatcher instance.
  const proxyDispatcher2 = getEgressDispatcher({
    id: "ip_proxy_test",
    mode: "proxy_url",
    ipAddress: "203.0.113.20",
    proxyUrl: sealedProxy,
  });
  assert.equal(proxyDispatcher1, proxyDispatcher2);

  // Invalidating by id evicts the cached entry and returns a fresh ProxyAgent.
  invalidateEgressDispatcher("ip_proxy_test");
  const proxyDispatcher3 = getEgressDispatcher({
    id: "ip_proxy_test",
    mode: "proxy_url",
    ipAddress: "203.0.113.20",
    proxyUrl: sealedProxy,
  });
  assert.ok(proxyDispatcher3 instanceof ProxyAgent);
  assert.notEqual(proxyDispatcher3, proxyDispatcher1);
  createdDispatchers.add(proxyDispatcher3);

  // local_interface uses undici Agent bound to localAddress (not ProxyAgent).
  const nicDispatcher1 = getEgressDispatcher({
    id: "ip_nic_test",
    mode: "local_interface",
    ipAddress: "198.51.100.55",
    proxyUrl: null,
  });
  assert.ok(nicDispatcher1 instanceof Agent);
  assert.ok(!(nicDispatcher1 instanceof ProxyAgent));
  createdDispatchers.add(nicDispatcher1);

  const nicDispatcher2 = getEgressDispatcher({
    id: "ip_nic_test",
    mode: "local_interface",
    ipAddress: "198.51.100.55",
    proxyUrl: null,
  });
  assert.equal(nicDispatcher1, nicDispatcher2);

  // Metadata proxy URI inside egress target is rejected even if stored.
  assert.throws(
    () =>
      getEgressDispatcher({
        id: "ip_bad_meta",
        mode: "proxy_url",
        ipAddress: "169.254.169.254",
        proxyUrl: "http://169.254.169.254:8080",
      }),
    /Blocked internal metadata\/link-local proxy host/,
  );
});

test("ticket actions enforce SLA priority validation and block non-admin internal notes", async () => {
  const { createTicket, replyTicket } = await import("../app/tickets/actions.ts");
  const userToken = signSession({
    userId: "usr_demo",
    email: "demo@cortexgate.ai",
    role: "user",
  });

  await withRequestCookies(`${SESSION_COOKIE}=${encodeURIComponent(userToken)}`, async () => {
    const badPriorityFd = new FormData();
    badPriorityFd.set("subject", "Test invalid priority");
    badPriorityFd.set("category", "routing");
    badPriorityFd.set("priority", "critical");
    badPriorityFd.set("body", "Checking SLA priority enforcement.");
    const badPriorityRes = await createTicket(badPriorityFd);
    assert.deepEqual(badPriorityRes, {
      ok: false,
      error: "Select a valid priority level.",
    });

    const badCategoryFd = new FormData();
    badCategoryFd.set("subject", "Test invalid category");
    badCategoryFd.set("category", "unknown");
    badCategoryFd.set("priority", "urgent");
    badCategoryFd.set("body", "Checking category validation.");
    const badCategoryRes = await createTicket(badCategoryFd);
    assert.deepEqual(badCategoryRes, {
      ok: false,
      error: "Select a valid ticket category.",
    });

    const internalReplyFd = new FormData();
    internalReplyFd.set("ticketId", "tkt_1001");
    internalReplyFd.set("body", "Attempting unauthorized internal staff note");
    internalReplyFd.set("isInternal", "true");
    const internalRes = await replyTicket(internalReplyFd);
    assert.deepEqual(internalRes, {
      ok: false,
      error: "Only admins can post internal staff notes.",
    });
  });

  // Unauthenticated callers fail closed on createTicket/replyTicket.
  await withRequestCookies("", async () => {
    const fd = new FormData();
    fd.set("subject", "Unauth ticket");
    fd.set("category", "billing");
    fd.set("priority", "normal");
    fd.set("body", "Should reject.");
    await assert.rejects(createTicket(fd), /Sign in required/);
  });
});
