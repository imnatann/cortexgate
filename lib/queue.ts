import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { jitteredBackoffMs } from "@/lib/circuit-breaker";
import type * as schema from "@/lib/db/schema";
import { backgroundJobs } from "@/lib/db/schema";

type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface EnqueueJobInput {
  /** Deterministic id prevents duplicate queued deliveries on retries. */
  id: string;
  topic: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

export type JobHandler = (payload: Record<string, unknown>, db: Db) => Promise<void>;

/**
 * Enqueues a background job inside either a caller's transaction (outbox pattern)
 * or directly against the DB. Duplicate deterministic IDs are ignored idempotently.
 */
export async function enqueueJob(executor: Db | Tx, input: EnqueueJobInput): Promise<void> {
  await executor
    .insert(backgroundJobs)
    .values({
      id: input.id,
      topic: input.topic,
      payload: input.payload,
      status: "pending",
      attempts: 0,
      maxAttempts: Math.max(1, input.maxAttempts ?? 3),
    })
    .onConflictDoNothing();
}

export interface DrainSummary {
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
}

/**
 * Claims due jobs using `FOR UPDATE SKIP LOCKED`, invokes registered handlers,
 * applies exponential backoff with jitter on transient error, and moves
 * persistently failing jobs to the Dead Letter Queue (`status = 'dlq'`).
 */
export async function drainPendingJobs(
  db: Db,
  handlers: Record<string, JobHandler>,
  batchSize = 10,
): Promise<DrainSummary> {
  const claimed = await db.transaction(async (tx) => {
    const result = await tx.execute<{
      id: string;
      topic: string;
      payload: Record<string, unknown>;
      attempts: number;
      max_attempts: number;
    }>(sql`
      SELECT id, topic, payload, attempts, max_attempts
      FROM background_jobs
      WHERE status = 'pending' AND run_at <= NOW()
      ORDER BY run_at ASC
      LIMIT ${Math.max(1, batchSize)}
      FOR UPDATE SKIP LOCKED
    `);
    return result.rows;
  });

  const summary: DrainSummary = {
    claimed: claimed.length,
    completed: 0,
    retried: 0,
    deadLettered: 0,
  };

  for (const job of claimed) {
    const handler = handlers[job.topic];
    const nextAttempt = job.attempts + 1;
    try {
      if (!handler) {
        throw new Error(`No job handler registered for topic "${job.topic}"`);
      }
      await handler(job.payload, db);
      await db
        .update(backgroundJobs)
        .set({ status: "completed", attempts: nextAttempt, lastError: null })
        .where(eq(backgroundJobs.id, job.id));
      summary.completed += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (nextAttempt >= job.max_attempts) {
        await db
          .update(backgroundJobs)
          .set({
            status: "dlq",
            attempts: nextAttempt,
            lastError: message.slice(0, 400),
          })
          .where(eq(backgroundJobs.id, job.id));
        summary.deadLettered += 1;
      } else {
        const delayMs = jitteredBackoffMs(nextAttempt, 250, 30_000);
        await db
          .update(backgroundJobs)
          .set({
            attempts: nextAttempt,
            lastError: message.slice(0, 400),
            runAt: new Date(Date.now() + delayMs),
          })
          .where(eq(backgroundJobs.id, job.id));
        summary.retried += 1;
      }
    }
  }

  return summary;
}

export async function queueStats(db: Db | null): Promise<{ pending: number; dlq: number }> {
  if (!db) return { pending: 0, dlq: 0 };
  const rows = await db.execute<{ status: string; n: number }>(sql`
    SELECT status, COUNT(*)::int AS n
    FROM background_jobs
    WHERE status IN ('pending', 'dlq')
    GROUP BY status
  `);
  let pending = 0;
  let dlq = 0;
  for (const row of rows.rows) {
    if (row.status === "pending") pending = Number(row.n);
    else if (row.status === "dlq") dlq = Number(row.n);
  }
  return { pending, dlq };
}
