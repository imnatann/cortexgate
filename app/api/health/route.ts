import { sql } from "drizzle-orm";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import { getDb, getReadDb } from "@/lib/db/queries";
import {
  evaluateEnvironmentGuardrails,
  getRuntimeEnv,
  getStagingUpstreamMode,
  isRequireDatabaseEnabled,
} from "@/lib/env";
import { queueStats } from "@/lib/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = performance.now();
  const env = getRuntimeEnv();
  const upstreamMode = getStagingUpstreamMode(env);
  const requireDb = isRequireDatabaseEnabled(env);
  const guardrails = evaluateEnvironmentGuardrails(env);
  const blockedGuardrails = guardrails.filter((item) => item.status === "block");
  const headers = {
    "cache-control": "no-store, no-cache, must-revalidate",
    "x-cortexgate-env": env,
  };

  let db = null;
  let readDb = null;
  try {
    db = getDb();
    readDb = getReadDb();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database environment validation failed";
    return Response.json(
      {
        status: "degraded",
        environment: env,
        upstreamMode,
        requireDatabase: requireDb,
        database: "blocked",
        error: message,
        guardrails,
        latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers },
    );
  }

  if (!db) {
    return Response.json(
      {
        status: requireDb ? "degraded" : "ok",
        environment: env,
        upstreamMode,
        requireDatabase: requireDb,
        database: requireDb ? "missing" : "fixtures",
        guardrails,
        latencyMs: Math.round(performance.now() - startedAt),
        circuits: upstreamBreakers.snapshot(),
        timestamp: new Date().toISOString(),
      },
      { status: requireDb ? 503 : 200, headers },
    );
  }

  try {
    await db.execute(sql`select 1`);
    let replicaOk: boolean | null = null;
    if (readDb && readDb !== db) {
      try {
        await readDb.execute(sql`select 1`);
        replicaOk = true;
      } catch {
        replicaOk = false;
      }
    }

    const queue = await queueStats(db);
    const circuits = upstreamBreakers.snapshot();
    const openCircuits = Object.values(circuits).filter((entry) => entry.state === "open").length;
    const degraded = replicaOk === false || blockedGuardrails.length > 0;

    return Response.json(
      {
        status: degraded ? "degraded" : "ok",
        environment: env,
        upstreamMode,
        requireDatabase: requireDb,
        database: "connected",
        ...(replicaOk !== null ? { replica: replicaOk ? "connected" : "error" } : {}),
        pool: {
          total: db.$client.totalCount,
          idle: db.$client.idleCount,
          waiting: db.$client.waitingCount,
        },
        queue,
        openCircuits,
        guardrails,
        latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
        timestamp: new Date().toISOString(),
      },
      { status: degraded ? 503 : 200, headers },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database ping failed";
    return Response.json(
      {
        status: "degraded",
        environment: env,
        upstreamMode,
        requireDatabase: requireDb,
        database: "error",
        error: message,
        guardrails,
        latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers },
    );
  }
}
