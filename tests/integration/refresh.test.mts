import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db/queries.ts";
import { gatewayAccounts, gatewayProviders } from "../../lib/db/schema.ts";
import { open, seal } from "../../lib/crypto.ts";
import { getProvider } from "../../lib/providers/registry.ts";
import { resolveConfig } from "../../lib/providers/settings.ts";

/**
 * Refresh through the real resolver and the real database: `resolveConfig` is the only place a
 * credential is read for a request, so this is where "an expired account still works" is proved.
 */

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

const ACCOUNT_ID = "acct_e2e_refresh";
const FAILING_ACCOUNT_ID = "acct_e2e_refresh_fail";
const PROVIDER_ID = "deepaicode";

let upstream: Server;
let deepaiSnapshot: typeof gatewayProviders.$inferSelect;

const account = (id: string) => ({
  id,
  providerId: PROVIDER_ID,
  label: `E2E ${id}`,
  credential: seal("stale-token"),
  refreshToken: seal("refresh-1"),
  expiresAt: new Date(Date.now() - 60_000),
  status: "enabled" as const,
  plan: "OAuth",
  usageNote: "-",
  earningsMicros: 0,
  lastChecked: "-",
  createdAt: "-",
});

const row = async (id: string) => {
  const db = getDb();
  assert.ok(db);
  const [found] = await db.select().from(gatewayAccounts).where(eq(gatewayAccounts.id, id));
  return found;
};

after(async () => {
  const db = getDb();
  if (db) {
    await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, ACCOUNT_ID));
    await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, FAILING_ACCOUNT_ID));
    if (deepaiSnapshot) {
      await db
        .update(gatewayProviders)
        .set({
          label: deepaiSnapshot.label,
          protocol: deepaiSnapshot.protocol,
          baseUrl: deepaiSnapshot.baseUrl,
          enabled: deepaiSnapshot.enabled,
          askPct: deepaiSnapshot.askPct,
          maxConcurrent: deepaiSnapshot.maxConcurrent,
          updatedAt: deepaiSnapshot.updatedAt,
        })
        .where(eq(gatewayProviders.id, PROVIDER_ID));
    }
  }
  if (upstream) await new Promise<void>((resolve) => upstream.close(() => resolve()));
  await db?.$client.end();
});

test("an expired account is refreshed and persisted before the request", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const [snapshot] = await db
    .select()
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, PROVIDER_ID));
  assert.ok(snapshot, "the seed has no deepaicode provider row");
  deepaiSnapshot = snapshot;

  upstream = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        accessToken: "fresh-token",
        refreshToken: "refresh-2",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      }),
    );
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const address = upstream.address();
  assert.ok(address && typeof address === "object", "stub upstream did not bind");
  await db
    .update(gatewayProviders)
    .set({ baseUrl: `http://127.0.0.1:${address.port}` })
    .where(eq(gatewayProviders.id, PROVIDER_ID));

  // A run killed between insert and `after` would otherwise fail the next one on a duplicate key.
  await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, ACCOUNT_ID));
  await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, FAILING_ACCOUNT_ID));
  await db.insert(gatewayAccounts).values(account(ACCOUNT_ID));

  const { config } = await resolveConfig(getProvider(PROVIDER_ID)!);
  assert.equal(config.apiKey, "fresh-token");

  const stored = await row(ACCOUNT_ID);
  assert.ok(stored);
  assert.equal(open(stored.credential), "fresh-token");
  assert.ok(stored.refreshToken !== null);
  assert.equal(open(stored.refreshToken), "refresh-2");
  assert.ok(stored.expiresAt !== null && stored.expiresAt.getTime() > Date.now());
  assert.equal(stored.lastChecked, "refreshed just now");
});

test("a failed refresh marks the account invalid and leaves the old credential", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  // The account above now holds a valid token, so it must not answer for this case.
  await db
    .update(gatewayAccounts)
    .set({ status: "disabled" })
    .where(eq(gatewayAccounts.id, ACCOUNT_ID));

  await new Promise<void>((resolve) => upstream.close(() => resolve()));
  upstream = createServer((_request, response) => {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "expired" }));
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const address = upstream.address();
  assert.ok(address && typeof address === "object", "stub upstream did not bind");
  await db
    .update(gatewayProviders)
    .set({ baseUrl: `http://127.0.0.1:${address.port}` })
    .where(eq(gatewayProviders.id, PROVIDER_ID));

  await db.insert(gatewayAccounts).values(account(FAILING_ACCOUNT_ID));

  const { config } = await resolveConfig(getProvider(PROVIDER_ID)!);
  assert.equal(config.apiKey, "stale-token");

  const stored = await row(FAILING_ACCOUNT_ID);
  assert.ok(stored);
  assert.equal(stored.status, "invalid");
  assert.equal(stored.lastChecked, "refresh failed");
});
