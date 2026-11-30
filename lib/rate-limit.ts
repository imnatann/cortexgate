import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "@/lib/db/schema";

type Db = NodePgDatabase<typeof schema>;

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
}

interface BucketState {
  tokens: number;
  updatedAtMs: number;
}

/**
 * In-memory Token Bucket used as fast path and fixture-mode fallback.
 */
export class MemoryTokenBucket {
  private readonly buckets = new Map<string, BucketState>();

  constructor(private readonly maxBuckets = 8192) {}

  consume(
    key: string,
    capacity: number,
    refillPerSec: number,
    cost = 1,
    nowMs = Date.now(),
  ): RateLimitDecision {
    const safeCapacity = Math.max(1, capacity);
    const safeRefill = Math.max(0.01, refillPerSec);
    const existing = this.buckets.get(key);

    const elapsedSec = existing ? Math.max(0, (nowMs - existing.updatedAtMs) / 1000) : 0;
    const available = existing
      ? Math.min(safeCapacity, existing.tokens + elapsedSec * safeRefill)
      : safeCapacity;

    if (available < cost) {
      this.buckets.set(key, { tokens: available, updatedAtMs: nowMs });
      const deficit = cost - available;
      return {
        allowed: false,
        limit: safeCapacity,
        remaining: Math.floor(available),
        retryAfterSec: Math.max(1, Math.ceil(deficit / safeRefill)),
      };
    }

    const remaining = available - cost;
    if (this.buckets.has(key)) {
      this.buckets.delete(key);
    } else if (this.buckets.size >= this.maxBuckets) {
      const oldest = this.buckets.keys().next().value;
      if (oldest !== undefined) this.buckets.delete(oldest);
    }
    this.buckets.set(key, { tokens: remaining, updatedAtMs: nowMs });

    return {
      allowed: true,
      limit: safeCapacity,
      remaining: Math.floor(remaining),
      retryAfterSec: 0,
    };
  }

  clear(): void {
    this.buckets.clear();
  }
}

export const localRateLimiter = new MemoryTokenBucket();

/**
 * Shared Postgres-backed Token Bucket for multi-instance limits across processes.
 * Falls back cleanly to the local token bucket when DB is absent.
 */
export async function consumeRateLimit(
  db: Db | null,
  bucketKey: string,
  capacity: number,
  refillPerSec: number,
  cost = 1,
): Promise<RateLimitDecision> {
  if (!db) {
    return localRateLimiter.consume(bucketKey, capacity, refillPerSec, cost);
  }

  const safeCapacity = Math.max(1, capacity);
  const safeRefill = Math.max(0.01, refillPerSec);

  return db.transaction(async (tx) => {
    await tx.execute(sql`
      INSERT INTO rate_limits (bucket_key, tokens, updated_at)
      VALUES (${bucketKey}, ${safeCapacity}, NOW())
      ON CONFLICT (bucket_key) DO NOTHING
    `);

    const locked = await tx.execute<{ tokens: number; elapsed_sec: number }>(sql`
      SELECT
        tokens,
        GREATEST(0, EXTRACT(EPOCH FROM (NOW() - updated_at))) AS elapsed_sec
      FROM rate_limits
      WHERE bucket_key = ${bucketKey}
      FOR UPDATE
    `);

    const row = locked.rows[0];
    if (!row) {
      return localRateLimiter.consume(bucketKey, safeCapacity, safeRefill, cost);
    }

    const available = Math.min(
      safeCapacity,
      Number(row.tokens) + Number(row.elapsed_sec) * safeRefill,
    );

    if (available < cost) {
      return {
        allowed: false,
        limit: safeCapacity,
        remaining: Math.floor(available),
        retryAfterSec: Math.max(1, Math.ceil((cost - available) / safeRefill)),
      };
    }

    const remaining = available - cost;
    await tx.execute(sql`
      UPDATE rate_limits
      SET tokens = ${remaining}, updated_at = NOW()
      WHERE bucket_key = ${bucketKey}
    `);

    return {
      allowed: true,
      limit: safeCapacity,
      remaining: Math.floor(remaining),
      retryAfterSec: 0,
    };
  });
}
