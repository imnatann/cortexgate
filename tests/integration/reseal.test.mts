import test, { after } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { open, seal } from "../../lib/crypto.ts";
import { getDb } from "../../lib/db/queries.ts";
import { resealCredentials } from "../../lib/db/reseal.ts";
import { gatewayAccounts } from "../../lib/db/schema.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const PROBE_ID = "probe-reseal";
const PLAINTEXT = "sk-probe-reseal-secret";

/* resealCredentials rewrites every row by design, so the test snapshots the table and puts it back. */
type Row = { id: string; credential: string; refreshToken: string | null };
let original: Row[] = [];

after(async () => {
  const db = getDb();
  if (!db) return;
  for (const row of original) {
    await db
      .update(gatewayAccounts)
      .set({ credential: row.credential, refreshToken: row.refreshToken })
      .where(eq(gatewayAccounts.id, row.id));
  }
  await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, PROBE_ID));
  await db.$client.end();
});

test("resealCredentials re-encrypts a credential from the old passphrase", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  original = await db
    .select({
      id: gatewayAccounts.id,
      credential: gatewayAccounts.credential,
      refreshToken: gatewayAccounts.refreshToken,
    })
    .from(gatewayAccounts);

  await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, PROBE_ID));
  await db.insert(gatewayAccounts).values({
    id: PROBE_ID,
    providerId: "codex",
    label: "Reseal probe",
    credential: seal(PLAINTEXT, "old-secret"),
    refreshToken: null,
    status: "enabled",
    plan: "Plus",
    usageNote: "probe",
    earningsMicros: 0,
    lastChecked: "probe",
    createdAt: "2026-01-01",
  });

  const [before] = await db
    .select({ credential: gatewayAccounts.credential })
    .from(gatewayAccounts)
    .where(eq(gatewayAccounts.id, PROBE_ID));
  assert.ok(before);
  assert.equal(open(before.credential, "old-secret"), PLAINTEXT);

  const result = await resealCredentials("old-secret", "new-secret");
  assert.ok(result.accounts >= 1);
  assert.ok(result.values >= 1);

  const [after] = await db
    .select({ credential: gatewayAccounts.credential })
    .from(gatewayAccounts)
    .where(eq(gatewayAccounts.id, PROBE_ID));
  assert.ok(after);
  assert.notEqual(after.credential, before.credential);
  assert.equal(open(after.credential, "new-secret"), PLAINTEXT);
  assert.throws(() => open(after.credential, "old-secret"));
});

test("resealCredentials refuses identical secrets", { skip }, async () => {
  await assert.rejects(() => resealCredentials("same", "same"), {
    message: "Refusing to reseal: the old and new secrets are identical.",
  });
});

test("a wrong old secret aborts the transaction and writes nothing", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const [before] = await db
    .select({ credential: gatewayAccounts.credential })
    .from(gatewayAccounts)
    .where(eq(gatewayAccounts.id, PROBE_ID));
  assert.ok(before);

  await assert.rejects(() => resealCredentials("not-the-secret", "another-secret"));

  const [after] = await db
    .select({ credential: gatewayAccounts.credential })
    .from(gatewayAccounts)
    .where(eq(gatewayAccounts.id, PROBE_ID));
  assert.ok(after);
  assert.equal(after.credential, before.credential);
});
