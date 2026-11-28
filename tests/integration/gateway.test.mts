import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db/queries.ts";
import { apiKeys, traces } from "../../lib/db/schema.ts";
import { hashKey } from "../../lib/db/keys.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

after(async () => {
  await getDb()?.$client.end();
});

test("gateway writes fit the real schema and roll back cleanly", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const traceId = `req_test_${randomUUID()}`;
  const keyId = `key_test_${randomUUID()}`;
  const recordedAt = new Date();

  await assert.rejects(
    db.transaction(async (tx) => {
      const [trace] = await tx
        .insert(traces)
        .values({
          id: traceId,
          time: "00:00:00",
          recordedAt,
          route: "combo/coding-pro",
          modelId: "gpt-5.6-luna",
          pop: "SGP-01",
          ttftMs: 120,
          tokensIn: 10,
          tokensOut: 5,
          costMicros: 42,
          status: "200 OK",
          reasoningTokens: 7,
          askPct: 88,
          note: "integration probe",
        })
        .returning();
      assert.equal(trace?.id, traceId);
      assert.equal(trace?.reasoningTokens, 7);
      assert.equal(trace?.askPct, 88);
      assert.ok(trace?.recordedAt instanceof Date);

      const [key] = await tx
        .insert(apiKeys)
        .values({
          id: keyId,
          name: "integration probe",
          prefix: "sk-cg-test...test",
          keyHash: hashKey(`sk-cg-${randomUUID()}`),
          allowedRoutes: [],
          spendMicros: 0,
          capMicros: 1_000_000,
          lastUsed: "never",
          zeroRetention: true,
          createdAt: "2026-11-28",
        })
        .returning({ id: apiKeys.id, spendMicros: apiKeys.spendMicros });
      assert.equal(key?.id, keyId);
      assert.equal(key?.spendMicros, 0);

      throw new Error("rollback probe");
    }),
    /rollback probe/,
  );

  assert.equal((await db.select().from(traces).where(eq(traces.id, traceId))).length, 0);
  assert.equal((await db.select().from(apiKeys).where(eq(apiKeys.id, keyId))).length, 0);
});
