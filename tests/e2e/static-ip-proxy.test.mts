import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, request as httpRequest, type Server } from "node:http";
import net from "node:net";
import { eq, inArray } from "drizzle-orm";
import { POST } from "../../app/api/v1/chat/completions/route.ts";
import { catalogCache, keyLookupCache } from "../../lib/cache.ts";
import { upstreamBreakers } from "../../lib/circuit-breaker.ts";
import { seal } from "../../lib/crypto.ts";
import { hashPassword } from "../../lib/auth.ts";
import { displayPrefix, hashKey } from "../../lib/db/keys.ts";
import { getDb } from "../../lib/db/queries.ts";
import {
  apiKeys,
  backgroundJobs,
  consoleUsers,
  egressIps,
  gatewayAccounts,
  gatewayProviders,
  ledgerEntries,
  rateLimits,
  traces,
} from "../../lib/db/schema.ts";
import { invalidateEgressDispatcher } from "../../lib/providers/egress.ts";
import { drainGatewayJobs } from "../../lib/providers/workers.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
process.env.CORTEXGATE_SECRET ??= "test-encryption-secret";

const tag = randomUUID().slice(0, 8);
const fundedUserId = `usr_e2e_px_ok_${tag}`;
const emptyUserId = `usr_e2e_px_zero_${tag}`;
const fundedKeyId = `key_e2e_px_ok_${tag}`;
const emptyKeyId = `key_e2e_px_zero_${tag}`;
const fundedSecret = `sk-cg-e2e-px-ok-${randomUUID()}`;
const emptySecret = `sk-cg-e2e-px-zero-${randomUUID()}`;
const ledgerId = `led_e2e_px_${tag}`;
const ipId = `ip_e2e_px_${tag}`;
const accountId = `acct_e2e_px_${tag}`;
const accountLabel = `Proxy E2E Account ${tag}`;
const ipLabel = `E2E Static Proxy ${tag}`;

let upstreamServer: Server;
let proxyServer: Server;
let clineSnapshot: typeof gatewayProviders.$inferSelect;
const cleanupTraceIds: string[] = [];

const proxySeen: Array<{
  method: string;
  url: string;
  proxyAuthorization: string | undefined;
}> = [];
const connectTunnelsSeen: string[] = [];
const upstreamHeadersSeen: Array<{
  authorization: string | undefined;
  viaStaticProxy: string | undefined;
}> = [];

before(async () => {
  if (skip) return;
  const db = getDb();
  assert.ok(db);

  upstreamServer = createServer((req, res) => {
    upstreamHeadersSeen.push({
      authorization: req.headers.authorization,
      viaStaticProxy: req.headers["x-via-static-proxy"] as string | undefined,
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        id: "chatcmpl_proxy_e2e",
        object: "chat.completion",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "Answered via static proxy" },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 12, completion_tokens: 8 },
      }),
    );
  });
  await new Promise<void>((resolve) => upstreamServer.listen(0, "127.0.0.1", resolve));
  const upAddr = upstreamServer.address() as net.AddressInfo;

  // Real local HTTP proxy supporting both HTTP forwarding (used by undici ProxyAgent for http:// targets)
  // and HTTP CONNECT tunneling (used for HTTPS / raw tunnel checks).
  proxyServer = createServer((req, res) => {
    proxySeen.push({
      method: req.method ?? "",
      url: req.url ?? "",
      proxyAuthorization: req.headers["proxy-authorization"],
    });
    const target = new URL(req.url!);
    const headers: Record<string, string | string[] | undefined> = { ...req.headers };
    delete headers["proxy-authorization"];
    delete headers["proxy-connection"];
    headers["x-via-static-proxy"] = ipLabel;

    const fwd = httpRequest(
      {
        hostname: target.hostname,
        port: Number(target.port),
        path: `${target.pathname}${target.search}`,
        method: req.method,
        headers,
      },
      (upRes) => {
        res.writeHead(upRes.statusCode ?? 502, upRes.headers);
        upRes.pipe(res);
      },
    );
    fwd.on("error", (err) => {
      res.writeHead(502, { "content-type": "text/plain" });
      res.end(err.message);
    });
    req.pipe(fwd);
  });

  proxyServer.on("connect", (req, clientSocket, head) => {
    connectTunnelsSeen.push(req.url ?? "");
    const [host, portStr] = (req.url ?? "").split(":");
    const port = Number(portStr || 80);
    const serverSocket = net.connect(port, host, () => {
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) serverSocket.write(head);
      serverSocket.pipe(clientSocket);
      clientSocket.pipe(serverSocket);
    });
    serverSocket.on("error", () => clientSocket.destroy());
  });

  await new Promise<void>((resolve) => proxyServer.listen(0, "127.0.0.1", resolve));
  const pxAddr = proxyServer.address() as net.AddressInfo;

  const [snapshot] = await db
    .select()
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, "cline"));
  assert.ok(snapshot);
  clineSnapshot = snapshot;

  await db
    .update(gatewayProviders)
    .set({
      baseUrl: `http://127.0.0.1:${upAddr.port}`,
      enabled: true,
      askPct: 80,
      maxConcurrent: 8,
      requireStaticIp: true,
      ipStrategy: "strict_sticky",
    })
    .where(eq(gatewayProviders.id, "cline"));

  await db.insert(egressIps).values({
    id: ipId,
    label: ipLabel,
    ipAddress: `203.0.113.${210 + (Math.floor(Math.random() * 40))}`,
    region: "ap-southeast",
    mode: "proxy_url",
    proxyUrlSealed: seal(`http://pxuser:pxpass@127.0.0.1:${pxAddr.port}`),
    maxAccountsGlobal: 10,
    enabled: true,
    healthStatus: "healthy",
    lastLatencyMs: 5,
    lastCheckedAt: null,
    notes: "E2E proxy test IP",
    createdAt: "2026-11-29",
  });

  await db.insert(gatewayAccounts).values({
    id: accountId,
    providerId: "cline",
    label: accountLabel,
    credential: seal("e2e-proxy-token"),
    refreshToken: null,
    expiresAt: null,
    status: "enabled",
    plan: "Manual",
    usageNote: "-",
    earningsMicros: 0,
    lastChecked: "-",
    createdAt: "2026-11-29",
    egressIpId: ipId,
  });

  await db.insert(consoleUsers).values([
    {
      id: fundedUserId,
      email: `e2e-funded-${tag}@example.com`,
      name: "E2E Funded",
      role: "user",
      status: "active",
      passwordHash: hashPassword("password123"),
      createdAt: "2026-11-29",
      lastLoginAt: null,
    },
    {
      id: emptyUserId,
      email: `e2e-zero-${tag}@example.com`,
      name: "E2E Zero",
      role: "user",
      status: "active",
      passwordHash: hashPassword("password123"),
      createdAt: "2026-11-29",
      lastLoginAt: null,
    },
  ]);

  await db.insert(ledgerEntries).values({
    id: ledgerId,
    userId: fundedUserId,
    date: "2026-11-29 12:00",
    type: "DEPOSIT",
    rail: "USDC",
    reference: `dep_${tag}`,
    txHash: `0x${tag}`,
    tokens: 0,
    amountMicros: 5_000_000,
    balanceAfterMicros: 5_000_000,
  });

  await db.insert(apiKeys).values([
    {
      id: fundedKeyId,
      userId: fundedUserId,
      name: "Funded Proxy E2E Key",
      prefix: displayPrefix(fundedSecret),
      keyHash: hashKey(fundedSecret),
      allowedRoutes: ["All models"],
      spendMicros: 0,
      reservedMicros: 0,
      capMicros: 10_000_000,
      lastUsed: "never",
      zeroRetention: true,
      createdAt: "2026-11-29",
    },
    {
      id: emptyKeyId,
      userId: emptyUserId,
      name: "Zero Balance E2E Key",
      prefix: displayPrefix(emptySecret),
      keyHash: hashKey(emptySecret),
      allowedRoutes: ["All models"],
      spendMicros: 0,
      reservedMicros: 0,
      capMicros: 10_000_000,
      lastUsed: "never",
      zeroRetention: true,
      createdAt: "2026-11-29",
    },
  ]);

  catalogCache.clear();
  keyLookupCache.clear();
  upstreamBreakers.reset();
});

after(async () => {
  invalidateEgressDispatcher();
  const db = getDb();
  if (db) {
    if (cleanupTraceIds.length > 0) {
      await db.delete(traces).where(inArray(traces.id, cleanupTraceIds));
      await db
        .delete(backgroundJobs)
        .where(
          inArray(
            backgroundJobs.id,
            cleanupTraceIds.flatMap((id) => [`rollup:${id}`, `acct_usage:${id}:${accountId}`]),
          ),
        );
    }
    await db
      .delete(rateLimits)
      .where(
        inArray(rateLimits.bucketKey, [
          `gw:key:${fundedKeyId}`,
          `gw:key:${emptyKeyId}`,
          "gw:ip:local",
        ]),
      );
    await db.delete(apiKeys).where(inArray(apiKeys.id, [fundedKeyId, emptyKeyId]));
    await db.delete(ledgerEntries).where(eq(ledgerEntries.id, ledgerId));
    await db.delete(consoleUsers).where(inArray(consoleUsers.id, [fundedUserId, emptyUserId]));
    await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, accountId));
    await db.delete(egressIps).where(eq(egressIps.id, ipId));
    if (clineSnapshot) {
      await db.update(gatewayProviders).set(clineSnapshot).where(eq(gatewayProviders.id, "cline"));
    }
  }
  proxyServer?.closeAllConnections?.();
  upstreamServer?.closeAllConnections?.();
  await Promise.all([
    new Promise<void>((r) => proxyServer?.close(() => r())),
    new Promise<void>((r) => upstreamServer?.close(() => r())),
  ]);
  catalogCache.clear();
  keyLookupCache.clear();
  upstreamBreakers.reset();
  await db?.$client.end();
});

test(
  "POST /api/v1/chat/completions dispatches via ProxyAgent, records egressIpLabel & accountLabel, and increments requestsServed",
  { skip },
  async () => {
    const db = getDb();
    assert.ok(db);

    const res = await POST(
      new Request("http://localhost/api/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${fundedSecret}`,
          "content-type": "application/json",
          "x-cortexgate-provider": "cline",
        },
        body: JSON.stringify({
          model: "anthropic/claude-3.7-sonnet",
          stream: false,
          messages: [{ role: "user", content: "Route through static proxy" }],
        }),
      }),
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-cortexgate-provider"), "cline");
    const traceId = res.headers.get("x-cortexgate-trace-id") ?? "";
    assert.ok(traceId.startsWith("req_"));
    cleanupTraceIds.push(traceId);

    const body = (await res.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    assert.equal(body.choices[0]?.message.content, "Answered via static proxy");

    // Verify local proxy handled the outbound request with proxy-authorization and tagged upstream.
    assert.equal(proxySeen.length, 1);
    assert.equal(proxySeen[0]?.method, "POST");
    assert.ok(proxySeen[0]?.proxyAuthorization?.startsWith("Basic "));
    assert.equal(upstreamHeadersSeen.length, 1);
    assert.equal(upstreamHeadersSeen[0]?.authorization, "Bearer e2e-proxy-token");
    assert.equal(upstreamHeadersSeen[0]?.viaStaticProxy, ipLabel);

    // Verify trace recorded tenant userId, static egress IP, and accountLabel.
    const [traceRow] = await db.select().from(traces).where(eq(traces.id, traceId));
    assert.ok(traceRow);
    assert.equal(traceRow.userId, fundedUserId);
    assert.equal(traceRow.egressIpId, ipId);
    assert.equal(traceRow.egressIpLabel, ipLabel);
    assert.equal(traceRow.accountLabel, accountLabel);

    // Drain outbox jobs and confirm account requestsServed incremented.
    await drainGatewayJobs(db);
    const [acctRow] = await db
      .select()
      .from(gatewayAccounts)
      .where(eq(gatewayAccounts.id, accountId));
    assert.equal(acctRow?.requestsServed, 1);

    // Verify CONNECT tunnel handler on the local proxy also works end-to-end.
    const pxAddr = proxyServer.address() as net.AddressInfo;
    const upAddr = upstreamServer.address() as net.AddressInfo;
    await new Promise<void>((resolve, reject) => {
      const sock = net.connect(pxAddr.port, "127.0.0.1", () => {
        sock.write(`CONNECT 127.0.0.1:${upAddr.port} HTTP/1.1\r\nHost: 127.0.0.1:${upAddr.port}\r\n\r\n`);
      });
      sock.once("data", (chunk) => {
        try {
          assert.ok(chunk.toString("utf8").includes("200 Connection Established"));
          sock.destroy();
          resolve();
        } catch (err) {
          sock.destroy();
          reject(err);
        }
      });
      sock.on("error", reject);
    });
    assert.equal(connectTunnelsSeen.length, 1);
  },
);

test(
  "POST /api/v1/chat/completions rejects 402 insufficient_balance when user wallet balance <= 0",
  { skip },
  async () => {
    const proxyCountBefore = proxySeen.length;

    const res = await POST(
      new Request("http://localhost/api/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${emptySecret}`,
          "content-type": "application/json",
          "x-cortexgate-provider": "cline",
        },
        body: JSON.stringify({
          model: "anthropic/claude-3.7-sonnet",
          stream: false,
          messages: [{ role: "user", content: "Should fail 402" }],
        }),
      }),
    );

    assert.equal(res.status, 402);
    const json = (await res.json()) as { error: { type: string; message: string } };
    assert.equal(json.error.type, "insufficient_balance");
    assert.match(json.error.message, /balance/i);
    assert.equal(proxySeen.length, proxyCountBefore);
  },
);
