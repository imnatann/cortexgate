import os from "node:os";
import { monitorEventLoopDelay, type ELDHistogram } from "node:perf_hooks";
import { desc, eq, sql } from "drizzle-orm";
import { catalogCache, keyLookupCache } from "@/lib/cache";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import { getDb } from "@/lib/db/queries";
import { getPublicEnvSummary, type PublicEnvSummary } from "@/lib/env";
import { backgroundJobs } from "@/lib/db/schema";
import { getGoldenSignalsSnapshot } from "@/lib/observability";
import { PROVIDER_IDS } from "@/lib/providers/registry";
import { queueStats } from "@/lib/queue";

const ELD_RESOLUTION_MS = 20;

const globalForHealth = globalThis as typeof globalThis & {
  __cortexgateEldMonitor?: ELDHistogram;
};

function getEventLoopMonitor(): ELDHistogram {
  if (!globalForHealth.__cortexgateEldMonitor) {
    const monitor = monitorEventLoopDelay({ resolution: ELD_RESOLUTION_MS });
    monitor.enable();
    const maybeUnref = monitor as unknown as { unref?: () => void };
    if (typeof maybeUnref.unref === "function") {
      maybeUnref.unref();
    }
    globalForHealth.__cortexgateEldMonitor = monitor;
  }
  return globalForHealth.__cortexgateEldMonitor;
}

// Keep a single persistent monitor running so p50/p99 lag reflect continuous runtime behavior.
getEventLoopMonitor();

function toMb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 100) / 100;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function readPercentileMs(monitor: ELDHistogram, percentile: number): number {
  if (monitor.count === 0) return 0;
  const rawNs = monitor.percentile(percentile);
  if (!Number.isFinite(rawNs) || rawNs <= 0) return 0;
  return Math.max(0, round2(rawNs / 1_000_000 - ELD_RESOLUTION_MS));
}

export interface ServerHealthSnapshot {
  timestamp: string;
  environment: PublicEnvSummary;
  process: {
    uptimeSec: number;
    nodeVersion: string;
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
    eventLoopLagP50Ms: number;
    eventLoopLagP99Ms: number;
  };
  system: {
    platform: string;
    cpus: number;
    loadAvg1m: number;
    loadAvg5m: number;
    loadAvg15m: number;
    totalMemMb: number;
    freeMemMb: number;
  };
  postgres: {
    connected: boolean;
    dbSizeBytes: number;
    activeConnections: number;
    totalConnections: number;
    poolTotal: number;
    poolIdle: number;
    poolWaiting: number;
    tables: Array<{ name: string; rows: number; totalBytes: number }>;
  };
  gateway: {
    signals: ReturnType<typeof getGoldenSignalsSnapshot>;
    queue: {
      pending: number;
      dlq: number;
      dlqJobs: Array<{
        id: string;
        topic: string;
        attempts: number;
        maxAttempts: number;
        lastError: string | null;
        createdAt: string;
      }>;
    };
    circuits: Record<string, { state: string; failures: number; lastError?: string }>;
    caches: {
      keys: { size: number; hits: number; misses: number };
      catalog: { size: number; hits: number; misses: number };
    };
  };
  platformTotals: {
    users: number;
    admins: number;
    suspendedUsers: number;
    openTickets: number;
    breachedTickets: number;
    activeEgressIps: number;
    activeKeys: number;
    traces24h: number;
  };
}

function buildCircuitSnapshot(): Record<
  string,
  { state: string; failures: number; lastError?: string }
> {
  const circuits: Record<string, { state: string; failures: number; lastError?: string }> = {};
  for (const id of PROVIDER_IDS) {
    circuits[id] = { state: "closed", failures: 0 };
  }
  for (const [id, entry] of Object.entries(upstreamBreakers.snapshot())) {
    circuits[id] = entry;
  }
  return circuits;
}

export async function collectServerHealth(): Promise<ServerHealthSnapshot> {
  const monitor = getEventLoopMonitor();
  const mem = process.memoryUsage();
  const [load1 = 0, load5 = 0, load15 = 0] = os.loadavg();
  const environment = getPublicEnvSummary();
  let db: ReturnType<typeof getDb> = null;
  try {
    db = getDb();
  } catch {
    db = null;
  }

  const processSnapshot = {
    uptimeSec: Math.floor(process.uptime()),
    nodeVersion: process.version,
    rssMb: toMb(mem.rss),
    heapUsedMb: toMb(mem.heapUsed),
    heapTotalMb: toMb(mem.heapTotal),
    externalMb: toMb(mem.external),
    eventLoopLagP50Ms: readPercentileMs(monitor, 50),
    eventLoopLagP99Ms: readPercentileMs(monitor, 99),
  };

  const systemSnapshot = {
    platform: os.platform(),
    cpus: os.cpus().length,
    loadAvg1m: round2(load1),
    loadAvg5m: round2(load5),
    loadAvg15m: round2(load15),
    totalMemMb: toMb(os.totalmem()),
    freeMemMb: toMb(os.freemem()),
  };

  const baseCaches = {
    keys: keyLookupCache.stats(),
    catalog: catalogCache.stats(),
  };

  const baseCircuits = buildCircuitSnapshot();
  const baseSignals = getGoldenSignalsSnapshot();

  const emptyTotals = {
    users: 0,
    admins: 0,
    suspendedUsers: 0,
    openTickets: 0,
    breachedTickets: 0,
    activeEgressIps: 0,
    activeKeys: 0,
    traces24h: 0,
  };

  const poolTotal = db ? db.$client.totalCount : 0;
  const poolIdle = db ? db.$client.idleCount : 0;
  const poolWaiting = db ? db.$client.waitingCount : 0;

  if (!db) {
    return {
      timestamp: new Date().toISOString(),
      environment,
      process: processSnapshot,
      system: systemSnapshot,
      postgres: {
        connected: false,
        dbSizeBytes: 0,
        activeConnections: 0,
        totalConnections: 0,
        poolTotal,
        poolIdle,
        poolWaiting,
        tables: [],
      },
      gateway: {
        signals: baseSignals,
        queue: { pending: 0, dlq: 0, dlqJobs: [] },
        circuits: baseCircuits,
        caches: baseCaches,
      },
      platformTotals: emptyTotals,
    };
  }

  try {
    const [
      sizeResult,
      connResult,
      tableResult,
      queue,
      dlqRows,
      userTotals,
      ticketTotals,
      ipTotals,
      keyTotals,
      traceTotals,
    ] = await Promise.all([
      db.execute<{ db_size_bytes: string | number }>(
        sql`SELECT pg_database_size(current_database())::bigint AS db_size_bytes`,
      ),
      db.execute<{ active_connections: number; total_connections: number }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE state = 'active')::int AS active_connections,
          COUNT(*)::int AS total_connections
        FROM pg_stat_activity
        WHERE datname = current_database()
      `),
      db.execute<{ name: string; rows: string | number; total_bytes: string | number }>(sql`
        SELECT
          c.relname AS name,
          GREATEST(0, COALESCE(s.n_live_tup, c.reltuples::bigint, 0))::bigint AS rows,
          pg_total_relation_size(c.oid)::bigint AS total_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY pg_total_relation_size(c.oid) DESC, c.relname ASC
      `),
      queueStats(db),
      db
        .select({
          id: backgroundJobs.id,
          topic: backgroundJobs.topic,
          attempts: backgroundJobs.attempts,
          maxAttempts: backgroundJobs.maxAttempts,
          lastError: backgroundJobs.lastError,
          createdAt: backgroundJobs.createdAt,
        })
        .from(backgroundJobs)
        .where(eq(backgroundJobs.status, "dlq"))
        .orderBy(desc(backgroundJobs.createdAt))
        .limit(50),
      db.execute<{ users: number; admins: number; suspended_users: number }>(sql`
        SELECT
          COUNT(*)::int AS users,
          COUNT(*) FILTER (WHERE role = 'admin')::int AS admins,
          COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended_users
        FROM console_users
      `),
      db.execute<{ open_tickets: number; breached_tickets: number }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE status NOT IN ('resolved', 'closed'))::int AS open_tickets,
          COUNT(*) FILTER (WHERE status NOT IN ('resolved', 'closed') AND sla_due_at < NOW())::int AS breached_tickets
        FROM tickets
      `),
      db.execute<{ active_egress_ips: number }>(sql`
        SELECT COUNT(*) FILTER (WHERE enabled = true)::int AS active_egress_ips
        FROM egress_ips
      `),
      db.execute<{ active_keys: number }>(sql`
        SELECT COUNT(*)::int AS active_keys
        FROM api_keys
      `),
      db.execute<{ traces_24h: number }>(sql`
        SELECT COUNT(*) FILTER (WHERE recorded_at >= NOW() - INTERVAL '24 hours')::int AS traces_24h
        FROM traces
      `),
    ]);

    const sizeRow = sizeResult.rows[0];
    const connRow = connResult.rows[0];
    const userRow = userTotals.rows[0];
    const ticketRow = ticketTotals.rows[0];
    const ipRow = ipTotals.rows[0];
    const keyRow = keyTotals.rows[0];
    const traceRow = traceTotals.rows[0];

    return {
      timestamp: new Date().toISOString(),
      environment,
      process: processSnapshot,
      system: systemSnapshot,
      postgres: {
        connected: true,
        dbSizeBytes: Number(sizeRow?.db_size_bytes ?? 0),
        activeConnections: Number(connRow?.active_connections ?? 0),
        totalConnections: Number(connRow?.total_connections ?? 0),
        poolTotal: db.$client.totalCount,
        poolIdle: db.$client.idleCount,
        poolWaiting: db.$client.waitingCount,
        tables: tableResult.rows.map((row) => ({
          name: row.name,
          rows: Number(row.rows ?? 0),
          totalBytes: Number(row.total_bytes ?? 0),
        })),
      },
      gateway: {
        signals: baseSignals,
        queue: {
          pending: queue.pending,
          dlq: queue.dlq,
          dlqJobs: dlqRows.map((job) => ({
            id: job.id,
            topic: job.topic,
            attempts: job.attempts,
            maxAttempts: job.maxAttempts,
            lastError: job.lastError,
            createdAt: job.createdAt.toISOString(),
          })),
        },
        circuits: baseCircuits,
        caches: baseCaches,
      },
      platformTotals: {
        users: Number(userRow?.users ?? 0),
        admins: Number(userRow?.admins ?? 0),
        suspendedUsers: Number(userRow?.suspended_users ?? 0),
        openTickets: Number(ticketRow?.open_tickets ?? 0),
        breachedTickets: Number(ticketRow?.breached_tickets ?? 0),
        activeEgressIps: Number(ipRow?.active_egress_ips ?? 0),
        activeKeys: Number(keyRow?.active_keys ?? 0),
        traces24h: Number(traceRow?.traces_24h ?? 0),
      },
    };
  } catch {
    return {
      timestamp: new Date().toISOString(),
      environment,
      process: processSnapshot,
      system: systemSnapshot,
      postgres: {
        connected: false,
        dbSizeBytes: 0,
        activeConnections: 0,
        totalConnections: 0,
        poolTotal: db.$client.totalCount,
        poolIdle: db.$client.idleCount,
        poolWaiting: db.$client.waitingCount,
        tables: [],
      },
      gateway: {
        signals: baseSignals,
        queue: { pending: 0, dlq: 0, dlqJobs: [] },
        circuits: baseCircuits,
        caches: baseCaches,
      },
      platformTotals: emptyTotals,
    };
  }
}
