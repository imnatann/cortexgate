import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { expiryFrom, refreshAccessToken } from "../lib/providers/oauth.ts";

/**
 * Expiry parsing and the refresh call on their own: no database, no route. The stub upstream is the
 * only fake, so the assertions are about the wire the provider would see.
 */

const servers: Server[] = [];

/** A stub upstream that answers one fixed reply and records the request it got. */
async function stub(reply: {
  status: number;
  body: unknown;
}): Promise<{ url: string; path: string[]; headers: Record<string, string>[] }> {
  const seen = { path: [] as string[], headers: [] as Record<string, string>[] };
  const server = createServer((request, response) => {
    seen.path.push(request.url ?? "");
    seen.headers.push(request.headers as Record<string, string>);
    response.writeHead(reply.status, { "content-type": "application/json" });
    response.end(JSON.stringify(reply.body));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object", "stub upstream did not bind");
  return { url: `http://127.0.0.1:${address.port}`, ...seen };
}

after(async () => {
  await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

test("expiryFrom reads seconds, milliseconds and relative lifetimes", () => {
  assert.equal(expiryFrom({ expiresAt: 1_900_000_000 }), 1_900_000_000_000);
  assert.equal(expiryFrom({ expiresAt: 1_900_000_000_000 }), 1_900_000_000_000);
  assert.equal(expiryFrom({ expiresIn: 600 }, 1_000), 601_000);
  assert.equal(expiryFrom({}), null);
  assert.equal(expiryFrom({ data: { expiresAt: 1_900_000_000 } }), 1_900_000_000_000);
  assert.equal(expiryFrom({ expiresAt: "soon" }), null);
});

test("refreshAccessToken posts the refresh headers and keeps the rotated token", async () => {
  const reply = await stub({
    status: 200,
    body: {
      accessToken: "fresh-token",
      refreshToken: "refresh-2",
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    },
  });

  const result = await refreshAccessToken(`${reply.url}/`, "refresh-1");

  assert.equal(result.credential, "fresh-token");
  assert.equal(result.refreshToken, "refresh-2");
  assert.ok(result.expiresAt !== null && result.expiresAt > Date.now());
  assert.equal(reply.path.at(-1), "/v2/plugin/auth/token/refresh");
  assert.equal(reply.headers.at(-1)?.["x-refresh-token"], "refresh-1");
  assert.equal(reply.headers.at(-1)?.["x-auth-refresh-source"], "plugin");
});

test("refreshAccessToken rejects when the upstream refuses", async () => {
  const reply = await stub({ status: 401, body: { error: "expired" } });

  await assert.rejects(refreshAccessToken(reply.url, "refresh-1"), /401/);
});
