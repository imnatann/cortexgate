/**
 * Golden Signals observability collector (Latency P50/P95/P99, Traffic, Errors, Saturation)
 * and zero-retention structured logging. Prompt bodies and secrets are stripped before emit.
 */

const SAMPLE_WINDOW = 1024;

type MetricSeriesName = "gateway_total_ms" | "gateway_ttft_ms" | "db_query_ms" | "upstream_ms";

const seriesSamples: Record<MetricSeriesName, number[]> = {
  gateway_total_ms: [],
  gateway_ttft_ms: [],
  db_query_ms: [],
  upstream_ms: [],
};

const trafficCounts = {
  total: 0,
  ok2xx: 0,
  err4xx: 0,
  err5xx: 0,
  rateLimited429: 0,
  failovers: 0,
  idempotentReplays: 0,
  circuitOpenRejects: 0,
};

const REDACTED_KEYS = new Set([
  "prompt",
  "content",
  "messages",
  "completion",
  "credential",
  "apikey",
  "api_key",
  "authorization",
  "password",
  "refreshtoken",
  "refresh_token",
]);

export function recordLatency(metric: MetricSeriesName, durationMs: number): void {
  if (!Number.isFinite(durationMs) || durationMs < 0) return;
  const bucket = seriesSamples[metric];
  if (bucket.length >= SAMPLE_WINDOW) bucket.shift();
  bucket.push(Math.round(durationMs * 100) / 100);
}

export function recordGatewayOutcome(outcome: {
  status: number;
  failover?: boolean;
  replayed?: boolean;
  circuitOpen?: boolean;
}): void {
  trafficCounts.total += 1;
  if (outcome.status === 429) trafficCounts.rateLimited429 += 1;
  if (outcome.status >= 200 && outcome.status < 300) trafficCounts.ok2xx += 1;
  else if (outcome.status >= 400 && outcome.status < 500) trafficCounts.err4xx += 1;
  else if (outcome.status >= 500) trafficCounts.err5xx += 1;

  if (outcome.failover) trafficCounts.failovers += 1;
  if (outcome.replayed) trafficCounts.idempotentReplays += 1;
  if (outcome.circuitOpen) trafficCounts.circuitOpenRejects += 1;
}

export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

export interface LatencySummary {
  count: number;
  p50: number;
  p95: number;
  p99: number;
}

function summarize(samples: readonly number[]): LatencySummary {
  return {
    count: samples.length,
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    p99: percentile(samples, 99),
  };
}

export function getGoldenSignalsSnapshot() {
  return {
    traffic: { ...trafficCounts },
    latencyMs: {
      gatewayTotal: summarize(seriesSamples.gateway_total_ms),
      gatewayTtft: summarize(seriesSamples.gateway_ttft_ms),
      dbQuery: summarize(seriesSamples.db_query_ms),
      upstream: summarize(seriesSamples.upstream_ms),
    },
  };
}

export function renderPrometheusMetrics(extra: {
  dbPoolTotal?: number;
  dbPoolIdle?: number;
  dbPoolWaiting?: number;
  pendingJobs?: number;
  dlqJobs?: number;
  openCircuits?: number;
}): string {
  const snap = getGoldenSignalsSnapshot();
  const lines = [
    "# TYPE cortexgate_requests_total counter",
    `cortexgate_requests_total{status_class="2xx"} ${snap.traffic.ok2xx}`,
    `cortexgate_requests_total{status_class="4xx"} ${snap.traffic.err4xx}`,
    `cortexgate_requests_total{status_class="5xx"} ${snap.traffic.err5xx}`,
    `cortexgate_rate_limited_total ${snap.traffic.rateLimited429}`,
    `cortexgate_failovers_total ${snap.traffic.failovers}`,
    `cortexgate_idempotent_replays_total ${snap.traffic.idempotentReplays}`,
    `cortexgate_circuit_open_rejects_total ${snap.traffic.circuitOpenRejects}`,
    "# TYPE cortexgate_gateway_latency_ms summary",
    `cortexgate_gateway_latency_ms{quantile="0.5"} ${snap.latencyMs.gatewayTotal.p50}`,
    `cortexgate_gateway_latency_ms{quantile="0.95"} ${snap.latencyMs.gatewayTotal.p95}`,
    `cortexgate_gateway_latency_ms{quantile="0.99"} ${snap.latencyMs.gatewayTotal.p99}`,
    `cortexgate_gateway_ttft_ms{quantile="0.99"} ${snap.latencyMs.gatewayTtft.p99}`,
    `cortexgate_db_pool_total ${extra.dbPoolTotal ?? 0}`,
    `cortexgate_db_pool_idle ${extra.dbPoolIdle ?? 0}`,
    `cortexgate_db_pool_waiting ${extra.dbPoolWaiting ?? 0}`,
    `cortexgate_queue_pending ${extra.pendingJobs ?? 0}`,
    `cortexgate_queue_dlq ${extra.dlqJobs ?? 0}`,
    `cortexgate_circuits_open ${extra.openCircuits ?? 0}`,
  ];
  return `${lines.join("\n")}\n`;
}

export function sanitizeLogFields(fields: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) continue;
    safe[k] = v;
  }
  return safe;
}

export function logStructured(
  level: "info" | "warn" | "error",
  event: string,
  fields: Record<string, unknown> = {},
): void {
  if (process.env.NODE_ENV === "test") return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...sanitizeLogFields(fields),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export function resetObservability(): void {
  for (const key of Object.keys(seriesSamples) as MetricSeriesName[]) {
    seriesSamples[key] = [];
  }
  trafficCounts.total = 0;
  trafficCounts.ok2xx = 0;
  trafficCounts.err4xx = 0;
  trafficCounts.err5xx = 0;
  trafficCounts.rateLimited429 = 0;
  trafficCounts.failovers = 0;
  trafficCounts.idempotentReplays = 0;
  trafficCounts.circuitOpenRejects = 0;
}
