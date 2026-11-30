import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "@/lib/db/schema";
import { gatewayAccounts, gatewayProviderModels } from "@/lib/db/schema";
import { logStructured } from "@/lib/observability";
import { drainPendingJobs, type DrainSummary, type JobHandler } from "@/lib/queue";

type Db = NodePgDatabase<typeof schema>;

export const GATEWAY_JOB_HANDLERS: Record<string, JobHandler> = {
  "provider.rollup": async (payload, db) => {
    const providerId = typeof payload.providerId === "string" ? payload.providerId : "";
    const modelId = typeof payload.modelId === "string" ? payload.modelId : "";
    const chargeMicros = Number(payload.chargeMicros ?? 0);
    const tokens = Number(payload.tokens ?? 0);
    const cachedTokens = Number(payload.cachedTokens ?? 0);
    if (!providerId || !modelId) return;

    await db
      .update(gatewayProviderModels)
      .set({
        earningsMicros: sql`${gatewayProviderModels.earningsMicros} + ${Math.max(0, Math.round(chargeMicros))}`,
        requests: sql`${gatewayProviderModels.requests} + 1`,
        tokens: sql`${gatewayProviderModels.tokens} + ${Math.max(0, Math.round(tokens))}`,
        cachedTokens: sql`${gatewayProviderModels.cachedTokens} + ${Math.max(0, Math.round(cachedTokens))}`,
      })
      .where(
        and(
          eq(gatewayProviderModels.providerId, providerId),
          eq(gatewayProviderModels.modelId, modelId),
        ),
      );
  },
  "account.usage": async (payload, db) => {
    const accountId = typeof payload.accountId === "string" ? payload.accountId : "";
    const is429 = payload.is429 === true;
    if (!accountId) return;

    await db
      .update(gatewayAccounts)
      .set({
        requestsServed: sql`${gatewayAccounts.requestsServed} + 1`,
        ...(is429
          ? { rateLimitHits: sql`${gatewayAccounts.rateLimitHits} + 1` }
          : {}),
      })
      .where(eq(gatewayAccounts.id, accountId));
  },
};

const activeDrains = new WeakMap<object, Promise<DrainSummary>>();

export async function drainGatewayJobs(db: Db, batchSize = 20): Promise<DrainSummary> {
  while (activeDrains.has(db)) {
    await activeDrains.get(db)?.catch(() => undefined);
  }
  const run = drainPendingJobs(db, GATEWAY_JOB_HANDLERS, batchSize).finally(() => {
    if (activeDrains.get(db) === run) {
      activeDrains.delete(db);
    }
  });
  activeDrains.set(db, run);
  return run;
}

let drainScheduled = false;

/**
 * Triggers non-blocking background outbox processing right after a gateway response settles
 * so provider rollups update asynchronously without adding latency to caller responses.
 */
export function scheduleGatewayDrain(db: Db): void {
  if (drainScheduled) return;
  drainScheduled = true;
  queueMicrotask(() => {
    drainScheduled = false;
    drainGatewayJobs(db).catch((error) => {
      logStructured("warn", "worker.drain_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  });
}
