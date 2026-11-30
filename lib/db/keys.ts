import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { keyLookupCache } from "@/lib/cache";
import { getStagingApiKeyPrefix, isKeyRejectedByEnvironment } from "@/lib/env";
import { getDb } from "@/lib/db/queries";
import { apiKeys, ledgerEntries } from "@/lib/db/schema";

type Db = NonNullable<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface KeyRecord {
  id: string;
  userId: string | null;
  name: string;
  allowedRoutes: string[];
  spendMicros: number;
  reservedMicros: number;
  capMicros: number;
}

export function hashKey(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function newKeySecret(): string {
  return `${getStagingApiKeyPrefix()}${randomBytes(16).toString("hex")}`;
}

export function displayPrefix(secret: string): string {
  return `${secret.slice(0, 10)}...${secret.slice(-4)}`;
}

/** The demo secret for a seeded key, matching lib/db/seed.ts. */
export function demoSecret(keyId: string): string {
  return `sk-cg-demo-${keyId.replace(/_/g, "-")}`;
}

export async function verifyKey(secret: string): Promise<KeyRecord | null> {
  if (isKeyRejectedByEnvironment(secret).rejected) return null;
  const db = getDb();
  if (!db) return null;
  const digest = hashKey(secret);

  const cached = keyLookupCache.get(`key:${digest}`) as KeyRecord | undefined;
  if (cached) return cached;

  const [row] = await db
    .select({
      id: apiKeys.id,
      userId: apiKeys.userId,
      name: apiKeys.name,
      allowedRoutes: apiKeys.allowedRoutes,
      spendMicros: apiKeys.spendMicros,
      reservedMicros: apiKeys.reservedMicros,
      capMicros: apiKeys.capMicros,
    })
    .from(apiKeys)
    .where(eq(apiKeys.keyHash, digest))
    .limit(1);

  if (!row) return null;
  keyLookupCache.set(`key:${digest}`, row, 10_000);
  return row;
}

/** Returns the user's current wallet balance in micro-USD from their latest ledger entry. */
export async function getUserBalanceMicros(db: Db | Tx, userId: string): Promise<number> {
  if (!userId) return 0;
  const [head] = await db
    .select({ balanceAfterMicros: ledgerEntries.balanceAfterMicros })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.userId, userId))
    .orderBy(desc(ledgerEntries.recordedAt), desc(ledgerEntries.id))
    .limit(1);
  return head?.balanceAfterMicros ?? 0;
}

/**
 * Atomically reserves worst-case budget on the primary DB before calling upstream,
 * preventing concurrent streams on the same key from overshooting `capMicros`.
 */
export async function reserveQuota(
  db: Db,
  keyId: string,
  amountMicros: number,
): Promise<boolean> {
  const safeAmount = Math.max(0, Math.round(amountMicros));
  if (safeAmount === 0) {
    const [row] = await db
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(and(eq(apiKeys.id, keyId), sql`${apiKeys.spendMicros} <= ${apiKeys.capMicros}`))
      .limit(1);
    return Boolean(row);
  }

  const [reserved] = await db
    .update(apiKeys)
    .set({
      reservedMicros: sql`${apiKeys.reservedMicros} + ${safeAmount}`,
    })
    .where(
      and(
        eq(apiKeys.id, keyId),
        sql`${apiKeys.spendMicros} + ${apiKeys.reservedMicros} + ${safeAmount} <= ${apiKeys.capMicros}`,
      ),
    )
    .returning({ id: apiKeys.id });

  return Boolean(reserved);
}

/** Releases an unused quota reservation when a request fails before settlement. */
export async function releaseQuotaReservation(
  db: Db,
  keyId: string,
  amountMicros: number,
): Promise<void> {
  const safeAmount = Math.max(0, Math.round(amountMicros));
  if (safeAmount === 0) return;
  await db
    .update(apiKeys)
    .set({
      reservedMicros: sql`GREATEST(0, ${apiKeys.reservedMicros} - ${safeAmount})`,
    })
    .where(eq(apiKeys.id, keyId));
}
