import { catalogCache, keyLookupCache, providerCache } from "@/lib/cache";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import { getDb } from "@/lib/db/queries";
import { getGoldenSignalsSnapshot, renderPrometheusMetrics } from "@/lib/observability";
import { queueStats } from "@/lib/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tokenSecret = process.env.CORTEXGATE_METRICS_TOKEN;
  if (tokenSecret) {
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (token !== tokenSecret) {
      return Response.json({ error: { type: "authentication_error", message: "Unauthorized." } }, { status: 401 });
    }
  }

  const db = getDb();
  const queue = await queueStats(db).catch(() => ({ pending: 0, dlq: 0 }));
  const circuits = upstreamBreakers.snapshot();
  const openCircuits = Object.values(circuits).filter((entry) => entry.state === "open").length;

  const url = new URL(request.url);
  const accept = request.headers.get("accept") ?? "";
  const wantProm = url.searchParams.get("format") === "prom" || accept.includes("text/plain");

  const headers = {
    "cache-control": "no-store, no-cache, must-revalidate",
  };

  if (wantProm) {
    const text = renderPrometheusMetrics({
      dbPoolTotal: db?.$client.totalCount ?? 0,
      dbPoolIdle: db?.$client.idleCount ?? 0,
      dbPoolWaiting: db?.$client.waitingCount ?? 0,
      pendingJobs: queue.pending,
      dlqJobs: queue.dlq,
      openCircuits,
    });
    return new Response(text, {
      status: 200,
      headers: {
        ...headers,
        "content-type": "text/plain; version=0.0.4; charset=utf-8",
      },
    });
  }

  return Response.json(
    {
      signals: getGoldenSignalsSnapshot(),
      saturation: {
        dbPool: db
          ? {
              total: db.$client.totalCount,
              idle: db.$client.idleCount,
              waiting: db.$client.waitingCount,
            }
          : null,
        queue,
        circuits,
      },
      caches: {
        keys: keyLookupCache.stats(),
        catalog: catalogCache.stats(),
        providers: providerCache.stats(),
      },
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers },
  );
}
