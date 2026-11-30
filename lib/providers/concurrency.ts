import { and, eq, lt, sql } from "drizzle-orm";
import type { getDb } from "@/lib/db/queries";
import { providerSlots } from "@/lib/db/schema";

type Db = NonNullable<ReturnType<typeof getDb>>;

/**
 * In-flight requests per provider for single-process / fixture mode (`acquire`).
 * Multi-instance production traffic uses `acquireDistributed` backed by `provider_slots`.
 */
const counts = new Map<string, number>();

/** Reserves a slot, or returns `null` when the provider is already at its limit. */
export function acquire(providerId: string, limit: number): (() => void) | null {
  const cap = limit >= 1 ? Math.floor(limit) : 1;
  const current = counts.get(providerId) ?? 0;
  if (current >= cap) return null;
  counts.set(providerId, current + 1);

  let released = false;
  return () => {
    // Idempotent: a double release would free a slot another request is using.
    if (released) return;
    released = true;
    const next = (counts.get(providerId) ?? 1) - 1;
    if (next <= 0) counts.delete(providerId);
    else counts.set(providerId, next);
  };
}

/**
 * Reserves a cluster-wide concurrency lease in `provider_slots` with TTL eviction
 * so replicas share upstream `maxConcurrent` and crashed nodes never pin slots forever.
 */
export async function acquireDistributed(
  db: Db | null,
  providerId: string,
  limit: number,
  ttlMs = 120_000,
): Promise<(() => Promise<void>) | null> {
  if (!db) {
    const syncRelease = acquire(providerId, limit);
    if (!syncRelease) return null;
    return async () => {
      syncRelease();
    };
  }

  const cap = limit >= 1 ? Math.floor(limit) : 1;
  const slotId = `slot_${crypto.randomUUID().replace(/-/g, "")}`;
  const expiresAt = new Date(Date.now() + Math.max(5_000, ttlMs));

  const granted = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`slot:${providerId}`}))`);
    await tx
      .delete(providerSlots)
      .where(and(eq(providerSlots.providerId, providerId), lt(providerSlots.expiresAt, new Date())));
    const [countRow] = await tx
      .select({ n: sql<number>`COUNT(*)::int` })
      .from(providerSlots)
      .where(eq(providerSlots.providerId, providerId));
    if ((countRow?.n ?? 0) >= cap) return false;
    await tx.insert(providerSlots).values({ id: slotId, providerId, expiresAt });
    return true;
  });

  if (!granted) return null;

  let released = false;
  return async () => {
    if (released) return;
    released = true;
    await db.delete(providerSlots).where(eq(providerSlots.id, slotId)).catch(() => undefined);
  };
}

export function inFlight(providerId: string): number {
  return counts.get(providerId) ?? 0;
}

/** Test seam: forget every reservation. */
export function resetLimiter(): void {
  counts.clear();
}
