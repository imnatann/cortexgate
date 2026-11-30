import { sql } from "drizzle-orm";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import { getDb, getReadDb } from "@/lib/db/queries";
import { queueStats } from "@/lib/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = performance.now();
  const db = getDb();
  const readDb = getReadDb();
  const requireDb = process.env.REQUIRE_DATABASE === "true";
  const headers = {
    "cache-control": "no-store, no-cache, must-revalidate",
  };

  if (!db) {
    return Response.json(
      {
        status: requireDb ? "degraded" : "ok",
        database: requireDb ? "missing" : "fixtures",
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

    return Response.json(
      {
        status: replicaOk === false ? "degraded" : "ok",
        database: "connected",
        ...(replicaOk !== null ? { replica: replicaOk ? "connected" : "error" } : {}),
        pool: {
          total: db.$client.totalCount,
          idle: db.$client.idleCount,
          waiting: db.$client.waitingCount,
        },
        queue,
        openCircuits,
        latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
        timestamp: new Date().toISOString(),
      },
      { status: replicaOk === false ? 503 : 200, headers },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database ping failed";
    return Response.json(
      {
        status: "degraded",
        database: "error",
        error: message,
        latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers },
    );
  }
}
