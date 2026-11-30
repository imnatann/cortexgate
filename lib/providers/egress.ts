import { createHash } from "node:crypto";
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { Agent, ProxyAgent, type Dispatcher } from "undici";
import { open } from "@/lib/crypto";
import type { EgressIpHealth, EgressIpMode } from "@/lib/data";
import type { getDb } from "@/lib/db/queries";
import { isUpstreamHostAllowedInStaging } from "@/lib/env";
import { egressIps, gatewayAccounts } from "@/lib/db/schema";

type Db = NonNullable<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface EgressIpTarget {
  id: string;
  mode: EgressIpMode;
  ipAddress: string;
  proxyUrl: string | null;
}

export interface PickedEgressIp {
  id: string;
  label: string;
  ipAddress: string;
  mode: EgressIpMode;
  proxyUrl: string | null;
}

export interface EgressProbeResult {
  ok: boolean;
  healthStatus: EgressIpHealth;
  latencyMs: number;
  statusCode?: number;
  error?: string;
}

const MAX_CACHED_DISPATCHERS = 256;
const dispatcherCache = new Map<string, { egressId: string; dispatcher: Dispatcher }>();

/**
 * Validates an outbound proxy URL before sealing or dialing.
 * Blocks cloud instance metadata and link-local ranges unconditionally; loopback hosts
 * (`127.0.0.1`, `localhost`, `::1`) require `allowLoopback` (DB-configured test proxies or env flag).
 */
export function validatedProxyUrl(
  raw: string,
  options?: { allowLoopback?: boolean },
): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Proxy URL is required when mode is proxy_url.");
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Proxy URL is not a valid URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Proxy URL must use http:// or https://.");
  }

  const host = url.hostname.toLowerCase();
  if (!host) {
    throw new Error("Proxy URL must include a host.");
  }

  const isMetadataOrLinkLocal =
    host === "metadata.google.internal" ||
    host === "metadata" ||
    /^169\.254\./.test(host) ||
    /^\[?(fe80:|fd00:ec2::254)/i.test(host) ||
    /^0\./.test(host);
  if (isMetadataOrLinkLocal) {
    throw new Error(`Blocked internal metadata/link-local proxy host: ${host}`);
  }

  const envAllowsLoopback =
    process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY === "true" ||
    process.env.CORTEXGATE_ALLOW_LOCAL_EGRESS_PROXY === "1" ||
    process.env.CORTEXGATE_ALLOW_LOCAL_PROXY === "true" ||
    process.env.CORTEXGATE_ALLOW_LOCAL_PROXY === "1";

  const allowLoopback = options?.allowLoopback === true || envAllowsLoopback;
  const isLoopback =
    host === "localhost" || host === "::1" || host === "[::1]" || /^127\./.test(host);

  if (isLoopback && !allowLoopback) {
    throw new Error(
      `Loopback proxy host ${host} is blocked unless permitted via DB configuration or env flag.`,
    );
  }

  return url.toString().replace(/\/$/, "");
}

function decryptProxyUrl(rawProxyUrl: string | null): string | null {
  if (!rawProxyUrl) return null;
  const opened = open(rawProxyUrl).trim();
  return opened === "" ? null : opened;
}

function configHash(egress: EgressIpTarget, resolvedProxyUrl: string | null): string {
  return createHash("sha256")
    .update(`${egress.id}|${egress.mode}|${egress.ipAddress}|${resolvedProxyUrl ?? ""}`)
    .digest("hex");
}

function buildDispatcher(egress: EgressIpTarget, allowLoopback: boolean): Dispatcher | undefined {
  if (egress.mode === "proxy_url") {
    const plainProxy = decryptProxyUrl(egress.proxyUrl);
    if (!plainProxy) return undefined;
    const validUri = validatedProxyUrl(plainProxy, { allowLoopback });
    return new ProxyAgent({ uri: validUri });
  }

  const localAddress = egress.ipAddress.trim();
  if (!localAddress) return undefined;
  return new Agent({
    connect: { localAddress },
  });
}

/**
 * Returns a cached undici `Dispatcher` (`ProxyAgent` or `localAddress` `Agent`) for an egress IP.
 * Returns `undefined` when `egress` is null or lacks usable transport config.
 */
export function getEgressDispatcher(egress: EgressIpTarget | null): Dispatcher | undefined {
  if (!egress) return undefined;

  const plainProxy = egress.mode === "proxy_url" ? decryptProxyUrl(egress.proxyUrl) : null;
  if (egress.mode === "proxy_url" && !plainProxy) return undefined;
  if (egress.mode === "local_interface" && !egress.ipAddress.trim()) return undefined;

  const validated =
    plainProxy !== null ? validatedProxyUrl(plainProxy, { allowLoopback: true }) : null;
  const key = configHash(egress, validated);

  const cached = dispatcherCache.get(key);
  if (cached) {
    // Refresh LRU order cleanly.
    dispatcherCache.delete(key);
    dispatcherCache.set(key, cached);
    return cached.dispatcher;
  }

  const dispatcher =
    egress.mode === "proxy_url" && validated
      ? new ProxyAgent({ uri: validated })
      : new Agent({ connect: { localAddress: egress.ipAddress.trim() } });

  if (dispatcherCache.size >= MAX_CACHED_DISPATCHERS) {
    const oldestKey = dispatcherCache.keys().next().value;
    if (oldestKey !== undefined) {
      dispatcherCache.delete(oldestKey);
    }
  }
  dispatcherCache.set(key, { egressId: egress.id, dispatcher });
  return dispatcher;
}

/** Evicts cached undici dispatchers for one egress IP (or all IPs when omitted). */
export function invalidateEgressDispatcher(egressId?: string): void {
  if (!egressId) {
    dispatcherCache.clear();
    return;
  }
  for (const [key, entry] of dispatcherCache.entries()) {
    if (entry.egressId === egressId) {
      dispatcherCache.delete(key);
    }
  }
}

/**
 * Picks the least-loaded enabled, non-offline Static IP that still has free slot capacity
 * under both the provider's `maxPerIp` limit and the IP's `maxAccountsGlobal` ceiling.
 */
export async function pickLeastUsedIpForProvider(
  tx: Db | Tx,
  providerId: string,
  maxPerIp: number,
): Promise<PickedEgressIp | null> {
  const [candidateIps, providerCounts, globalCounts] = await Promise.all([
    tx
      .select()
      .from(egressIps)
      .where(and(eq(egressIps.enabled, true), ne(egressIps.healthStatus, "offline")))
      .orderBy(asc(egressIps.label), asc(egressIps.id)),
    tx
      .select({
        egressIpId: gatewayAccounts.egressIpId,
        used: sql<number>`count(*)::int`,
      })
      .from(gatewayAccounts)
      .where(
        and(
          eq(gatewayAccounts.providerId, providerId),
          isNotNull(gatewayAccounts.egressIpId),
          ne(gatewayAccounts.status, "disabled"),
        ),
      )
      .groupBy(gatewayAccounts.egressIpId),
    tx
      .select({
        egressIpId: gatewayAccounts.egressIpId,
        used: sql<number>`count(*)::int`,
      })
      .from(gatewayAccounts)
      .where(
        and(isNotNull(gatewayAccounts.egressIpId), ne(gatewayAccounts.status, "disabled")),
      )
      .groupBy(gatewayAccounts.egressIpId),
  ]);

  const providerCountMap = new Map<string, number>();
  for (const row of providerCounts) {
    if (row.egressIpId) providerCountMap.set(row.egressIpId, Number(row.used));
  }

  const globalCountMap = new Map<string, number>();
  for (const row of globalCounts) {
    if (row.egressIpId) globalCountMap.set(row.egressIpId, Number(row.used));
  }

  const eligible = candidateIps
    .map((ip) => ({
      ip,
      providerUsed: providerCountMap.get(ip.id) ?? 0,
      globalUsed: globalCountMap.get(ip.id) ?? 0,
    }))
    .filter(
      ({ ip, providerUsed, globalUsed }) =>
        providerUsed < maxPerIp && globalUsed < ip.maxAccountsGlobal,
    );

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const aHealth = a.ip.healthStatus === "healthy" ? 0 : 1;
    const bHealth = b.ip.healthStatus === "healthy" ? 0 : 1;
    if (aHealth !== bHealth) return aHealth - bHealth;
    if (a.providerUsed !== b.providerUsed) return a.providerUsed - b.providerUsed;
    if (a.globalUsed !== b.globalUsed) return a.globalUsed - b.globalUsed;
    return a.ip.label.localeCompare(b.ip.label) || a.ip.id.localeCompare(b.ip.id);
  });

  const best = eligible[0]!.ip;
  return {
    id: best.id,
    label: best.label,
    ipAddress: best.ipAddress,
    mode: best.mode,
    proxyUrl: decryptProxyUrl(best.proxyUrlSealed),
  };
}

/**
 * Probes outbound connectivity through the configured Static IP (`ProxyAgent` or `localAddress`)
 * and returns measured latency and resulting health status.
 */
export async function probeEgressIpConnectivity(
  egress: EgressIpTarget,
  probeUrl = process.env.CORTEXGATE_EGRESS_PROBE_URL ??
    "http://connectivitycheck.gstatic.com/generate_204",
): Promise<EgressProbeResult> {
  const startedAt = performance.now();
  const timeoutMs = Math.max(
    500,
    Number(process.env.CORTEXGATE_EGRESS_PROBE_TIMEOUT_MS ?? 3_000),
  );

  // Enforce staging outbound guardrail on the probe destination unless using a local/allowlisted host.
  const targetVerdict = isUpstreamHostAllowedInStaging(probeUrl);
  const proxyTarget = egress.mode === "proxy_url" ? decryptProxyUrl(egress.proxyUrl) : null;
  const proxyHostAllowed = proxyTarget ? isUpstreamHostAllowedInStaging(proxyTarget).allowed : false;
  if (!targetVerdict.allowed && !proxyHostAllowed) {
    return {
      ok: false,
      healthStatus: "degraded",
      latencyMs: 1,
      error: targetVerdict.reason ?? "Blocked by staging outbound guardrail.",
    };
  }

  let dispatcher: Dispatcher | undefined;
  try {
    dispatcher = buildDispatcher(egress, true);
  } catch (error) {
    return {
      ok: false,
      healthStatus: "offline",
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      error: error instanceof Error ? error.message : String(error),
    };
  }

  if (!dispatcher) {
    return {
      ok: false,
      healthStatus: "offline",
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      error:
        egress.mode === "proxy_url"
          ? "Proxy URL is missing for proxy_url mode."
          : "Local interface IP address is missing.",
    };
  }

  try {
    const response = await fetch(probeUrl, {
      method: "GET",
      dispatcher,
      signal: AbortSignal.timeout(timeoutMs),
    } as RequestInit);
    await response.body?.cancel().catch(() => undefined);

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    if (response.status === 407) {
      return {
        ok: false,
        healthStatus: "offline",
        latencyMs,
        statusCode: response.status,
        error: "Proxy authentication required (HTTP 407).",
      };
    }
    if (response.status >= 500) {
      return {
        ok: false,
        healthStatus: "degraded",
        latencyMs,
        statusCode: response.status,
        error: `Probe endpoint responded HTTP ${response.status}.`,
      };
    }
    return {
      ok: true,
      healthStatus: latencyMs > 1200 ? "degraded" : "healthy",
      latencyMs,
      statusCode: response.status,
    };
  } catch (error) {
    return {
      ok: false,
      healthStatus: "offline",
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    await dispatcher.close().catch(() => undefined);
  }
}
