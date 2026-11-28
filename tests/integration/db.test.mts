import test, { after } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db/queries.ts";
import { apiKeys, gatewayAccounts, models } from "../../lib/db/schema.ts";
import { demoSecret, verifyKey } from "../../lib/db/keys.ts";
import { loadProviderSettings, resolveConfig } from "../../lib/providers/settings.ts";
import { getProvider } from "../../lib/providers/registry.ts";
import { costMicros, resolvePrice } from "../../lib/providers/billing.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

after(async () => {
  // node:test runs this file in its own process; close the pool so the run can exit.
  await getDb()?.$client.end();
});

test("verifyKey accepts a seeded secret and rejects wrong or prefix-only strings", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const accepted = await verifyKey(demoSecret("key_prod"));
  assert.equal(accepted?.id, "key_prod");
  assert.equal(await verifyKey("sk-cg-demo-key-not-a-real-key"), null);

  const [row] = await db
    .select({ prefix: apiKeys.prefix })
    .from(apiKeys)
    .where(eq(apiKeys.id, "key_prod"));
  assert.ok(row);
  assert.equal(await verifyKey(row.prefix), null);
});

test("loadProviderSettings returns six providers with masked credentials", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const settings = await loadProviderSettings();
  assert.equal(settings.length, 6);

  const rows = await db.select().from(gatewayAccounts);
  const stored = new Map(rows.map((row) => [row.id, row.credential]));
  let checked = 0;
  for (const provider of settings) {
    for (const account of provider.accounts) {
      const raw = stored.get(account.id);
      assert.ok(raw, `account ${account.id} has no stored row`);
      assert.notEqual(account.maskedCredential, raw);
      checked += 1;
    }
  }
  assert.ok(checked > 0, "seed has no gateway accounts");
});

test("resolveConfig returns the database credential for a provider with accounts", { skip }, async () => {
  const settings = await loadProviderSettings();
  // The seed gives `codex` two accounts but no base URL, so `configured` is false there by design;
  // what this asserts is the account-over-env rule, not reachability.
  const withAccounts = settings.find((entry) => entry.accounts.length > 0);
  assert.ok(withAccounts, "no provider has accounts in the seed");
  assert.equal(withAccounts.source, "database");
  const adapter = getProvider(withAccounts.id);
  assert.ok(adapter);

  const { config, enabled } = await resolveConfig(adapter);
  assert.ok(config.apiKey.length > 0);
  assert.equal(enabled, withAccounts.enabled);
});

test("resolvePrice and costMicros agree with a real catalog row", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  // Seed row: list $3.00 in / $15.00 out per Mtok. No gateway override for it, so askPct is the
  // seed default of 88.
  const [row] = await db
    .select()
    .from(models)
    .where(eq(models.id, "anthropic/claude-3.7-sonnet"));
  assert.ok(row);

  const price = resolvePrice({
    poolInMicros: row.poolInMicros,
    poolOutMicros: row.poolOutMicros,
    listInMicros: row.listInMicros,
    listOutMicros: row.listOutMicros,
    askPct: 88,
  });
  assert.equal(price.source, "ask");
  // 3.00 × (1 − 0.88) = 0.36 USD/Mtok = 360_000 µUSD; 15.00 × 0.12 = 1.80 USD/Mtok = 1_800_000 µUSD.
  assert.equal(price.inMicros, 360_000);
  assert.equal(price.outMicros, 1_800_000);

  // (1_000 × 360_000 + 500 × 1_800_000) / 1e6 = 1_260_000_000 / 1e6 = 1_260 µUSD.
  assert.equal(costMicros(price, 1_000, 500), 1_260);
});
