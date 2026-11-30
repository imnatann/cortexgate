import { and, asc, eq, ne, sql } from "drizzle-orm";
import { open, seal } from "@/lib/crypto";
import type { EgressIpMode, IpStrategy } from "@/lib/data";
import { getDb } from "@/lib/db/queries";
import { isUpstreamHostAllowedInStaging } from "@/lib/env";
import {
  egressIps,
  gatewayAccounts,
  gatewayProviderModels,
  gatewayProviders,
} from "@/lib/db/schema";
import { refreshAccessToken } from "./oauth";
import { PROVIDERS } from "./registry";
import type { ProviderAdapter, ProviderConfig } from "./types";

/**
 * Provider configuration lives in Postgres so it can be edited from the UI, with the environment as
 * a fallback. Resolution order per provider is: database row → env vars → nothing. A database row
 * with an empty `baseUrl` inherits the env URL rather than meaning "unset", so an operator can add
 * an account without retyping the host.
 */

export interface AccountView {
  id: string;
  label: string;
  /** Never the real credential: the UI only ever sees a mask. */
  maskedCredential: string;
  status: "enabled" | "disabled" | "invalid";
  plan: string;
  usageNote: string;
  earnings: number;
  lastChecked: string;
  createdAt: string;
  /** ISO timestamp, or null for a pasted credential that has no expiry to report. */
  expiresAt: string | null;
  egressIpId: string | null;
  egressIpLabel: string | null;
  egressIpAddress: string | null;
  requestsServed: number;
  rateLimitHits: number;
}

export interface ModelView {
  modelId: string;
  serving: boolean;
  askPct: number;
  marketIn: number;
  marketOut: number;
  earnings: number;
  requests: number;
  tokens: number;
  cachedTokens: number;
}

export interface ProviderSettings {
  id: string;
  label: string;
  protocol: ProviderAdapter["protocol"];
  /** Effective base URL: the database value, else the env value, else empty. */
  baseUrl: string;
  /** Raw database override; "" means the row inherits the env URL. The form edits this, not `baseUrl`. */
  baseUrlOverride: string;
  enabled: boolean;
  askPct: number;
  maxConcurrent: number;
  maxAccountsPerIp: number;
  requireStaticIp: boolean;
  ipStrategy: IpStrategy;
  accounts: AccountView[];
  models: ModelView[];
  configured: boolean;
  /** Where the credential came from, so the UI can explain why a provider is or is not reachable. */
  source: "database" | "env" | "none";
  /**
   * What still blocks a request. Derived here rather than in the UI, because "accounts exist but
   * there is no base URL" and "there is a base URL but no credential" look identical to a chip that
   * only knows `configured`.
   */
  missing: "none" | "baseUrl" | "credential" | "disabled";
  envPrefix: string;
  updatedAt: string;
}

export interface ResolvedEgressIp {
  id: string;
  label: string;
  ipAddress: string;
  mode: EgressIpMode;
  proxyUrl: string | null;
}

export interface ResolvedProviderConfig {
  config: ProviderConfig;
  enabled: boolean;
  accountId: string | null;
  accountLabel: string | null;
  egressIp: ResolvedEgressIp | null;
}

/** Shows enough to recognise a key and not enough to use it. */
export function maskCredential(value: string): string {
  if (value.length <= 10) return "•".repeat(Math.max(4, value.length));
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

const EMPTY_ACCOUNT: AccountView = {
  id: "",
  label: "",
  maskedCredential: "",
  status: "disabled",
  plan: "",
  usageNote: "",
  earnings: 0,
  lastChecked: "",
  createdAt: "",
  expiresAt: null,
  egressIpId: null,
  egressIpLabel: null,
  egressIpAddress: null,
  requestsServed: 0,
  rateLimitHits: 0,
};

type EgressIpRow = typeof egressIps.$inferSelect;
type DbOrTx =
  | NonNullable<ReturnType<typeof getDb>>
  | Parameters<Parameters<NonNullable<ReturnType<typeof getDb>>["transaction"]>[0]>[0];

function toAccountView(
  row: typeof gatewayAccounts.$inferSelect,
  ipMap: Map<string, EgressIpRow>,
): AccountView {
  const ip = row.egressIpId ? ipMap.get(row.egressIpId) : undefined;
  return {
    id: row.id,
    label: row.label,
    maskedCredential: maskCredential(open(row.credential)),
    status: row.status,
    plan: row.plan,
    usageNote: row.usageNote,
    earnings: row.earningsMicros / 1_000_000,
    lastChecked: row.lastChecked,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    egressIpId: row.egressIpId ?? null,
    egressIpLabel: ip?.label ?? null,
    egressIpAddress: ip?.ipAddress ?? null,
    requestsServed: row.requestsServed,
    rateLimitHits: row.rateLimitHits,
  };
}

function toModelView(row: typeof gatewayProviderModels.$inferSelect): ModelView {
  return {
    modelId: row.modelId,
    serving: row.serving,
    askPct: row.askPct,
    marketIn: row.marketInMicros / 1_000_000,
    marketOut: row.marketOutMicros / 1_000_000,
    earnings: row.earningsMicros / 1_000_000,
    requests: row.requests,
    tokens: row.tokens,
    cachedTokens: row.cachedTokens,
  };
}

/** The adapter list with no database: every provider reports its env-only state. */
function missingOf(baseUrl: string, credential: string, enabled: boolean): ProviderSettings["missing"] {
  if (!enabled) return "disabled";
  if (baseUrl === "") return "baseUrl";
  if (credential === "") return "credential";
  return "none";
}

function fromEnv(adapter: ProviderAdapter): ProviderSettings {
  const config = adapter.config();
  const configured = config.baseUrl !== "" && config.apiKey !== "";
  return {
    id: adapter.id,
    label: adapter.label,
    protocol: adapter.protocol,
    baseUrl: config.baseUrl,
    baseUrlOverride: "",
    enabled: true,
    askPct: 88,
    maxConcurrent: 4,
    maxAccountsPerIp: 2,
    requireStaticIp: false,
    ipStrategy: "strict_sticky",
    accounts: [],
    models: [],
    configured,
    source: configured ? "env" : "none",
    missing: missingOf(config.baseUrl, config.apiKey, true),
    envPrefix: adapter.envPrefix,
    updatedAt: "",
  };
}

/**
 * Counts non-disabled accounts (`status !== "disabled"`) pinned to `(providerId, egressIpId)`
 * for enforcing per-provider static IP caps.
 */
export async function countActiveAccountsOnIp(
  txOrDb: DbOrTx,
  providerId: string,
  egressIpId: string,
  excludeAccountId?: string,
): Promise<number> {
  const conditions = [
    eq(gatewayAccounts.providerId, providerId),
    eq(gatewayAccounts.egressIpId, egressIpId),
    ne(gatewayAccounts.status, "disabled"),
  ];
  if (excludeAccountId) {
    conditions.push(ne(gatewayAccounts.id, excludeAccountId));
  }
  const [row] = await txOrDb
    .select({ count: sql<number>`count(*)::int` })
    .from(gatewayAccounts)
    .where(and(...conditions));
  return Number(row?.count ?? 0);
}

/**
 * One query per table, then join in memory: the four tables are small and this keeps the loader to
 * four round trips instead of a per-provider fan-out. Never exposes decrypted `proxyUrlSealed`.
 */
export async function loadProviderSettings(): Promise<ProviderSettings[]> {
  const db = getDb();
  if (!db) return PROVIDERS.map(fromEnv);

  const [providers, accounts, models, ipRows] = await Promise.all([
    db.select().from(gatewayProviders).orderBy(asc(gatewayProviders.id)),
    db.select().from(gatewayAccounts).orderBy(asc(gatewayAccounts.label), asc(gatewayAccounts.id)),
    db.select().from(gatewayProviderModels).orderBy(asc(gatewayProviderModels.modelId)),
    db.select().from(egressIps).orderBy(asc(egressIps.label), asc(egressIps.id)),
  ]);

  const ipMap = new Map<string, EgressIpRow>(ipRows.map((ip) => [ip.id, ip]));

  return PROVIDERS.map((adapter) => {
    const env = adapter.config();
    const row = providers.find((entry) => entry.id === adapter.id);
    if (!row) return fromEnv(adapter);

    const ownAccounts = accounts.filter((entry) => entry.providerId === adapter.id);
    const activeAccount = ownAccounts.find((entry) => {
      if (entry.status !== "enabled") return false;
      if (row.requireStaticIp) {
        if (!entry.egressIpId) return false;
        const ip = ipMap.get(entry.egressIpId);
        if (!ip || !ip.enabled) return false;
      }
      return true;
    });
    const baseUrl = (row.baseUrl !== "" ? row.baseUrl : env.baseUrl).replace(/\/$/, "");
    // A database account wins over the env key: the UI is the source of truth once a row exists.
    const envFallbackKey = row.requireStaticIp ? "" : env.apiKey;
    const credential = activeAccount?.credential ?? envFallbackKey;
    const configured = baseUrl !== "" && credential !== "" && row.enabled;

    return {
      id: adapter.id,
      label: row.label,
      protocol: adapter.protocol,
      baseUrl,
      baseUrlOverride: row.baseUrl,
      enabled: row.enabled,
      askPct: row.askPct,
      maxConcurrent: row.maxConcurrent,
      maxAccountsPerIp: row.maxAccountsPerIp,
      requireStaticIp: row.requireStaticIp,
      ipStrategy: row.ipStrategy,
      accounts: ownAccounts.map((account) => toAccountView(account, ipMap)),
      models: models.filter((entry) => entry.providerId === adapter.id).map(toModelView),
      configured,
      source: activeAccount ? "database" : envFallbackKey !== "" ? "env" : "none",
      missing: missingOf(baseUrl, credential, row.enabled),
      envPrefix: adapter.envPrefix,
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

/** Refresh this far ahead of expiry, so a token does not expire mid-request. */
const REFRESH_SKEW_MS = 60_000;

/** Single-flight registry so concurrent requests share one in-process refresh per account. */
const refreshInFlight = new Map<string, Promise<string>>();

/**
 * The credential a request must send. An account with an expiry and a refresh token is refreshed
 * here via single-flight + Postgres advisory lock so parallel requests never race rotating tokens.
 */
async function resolveCredential(
  baseUrl: string,
  account: typeof gatewayAccounts.$inferSelect | undefined,
  envKey: string,
): Promise<string> {
  if (!account) return envKey;

  const stored = open(account.credential);
  if (account.expiresAt === null) return stored;
  if (account.expiresAt.getTime() - Date.now() > REFRESH_SKEW_MS) return stored;
  // Nothing to refresh with: leave `status` alone, the token may still be valid.
  if (account.refreshToken === null) return stored;

  // Staging guardrail: do not rotate live OAuth tokens unless the upstream host is permitted.
  if (!isUpstreamHostAllowedInStaging(baseUrl).allowed) return stored;

  const db = getDb();
  if (!db) return stored;

  const inflight = refreshInFlight.get(account.id);
  if (inflight) return inflight;

  const task = db
    .transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`oauth:${account.id}`}))`);
      const [latest] = await tx
        .select()
        .from(gatewayAccounts)
        .where(eq(gatewayAccounts.id, account.id))
        .limit(1);
      if (!latest) return stored;
      const latestStored = open(latest.credential);
      if (latest.expiresAt && latest.expiresAt.getTime() - Date.now() > REFRESH_SKEW_MS) {
        return latestStored;
      }
      if (!latest.refreshToken) return latestStored;

      try {
        const refreshed = await refreshAccessToken(baseUrl, open(latest.refreshToken));
        await tx
          .update(gatewayAccounts)
          .set({
            credential: seal(refreshed.credential),
            refreshToken: refreshed.refreshToken === "" ? null : seal(refreshed.refreshToken),
            expiresAt: refreshed.expiresAt === null ? null : new Date(refreshed.expiresAt),
            lastChecked: "refreshed just now",
          })
          .where(eq(gatewayAccounts.id, latest.id));
        return refreshed.credential;
      } catch {
        await tx
          .update(gatewayAccounts)
          .set({ status: "invalid", lastChecked: "refresh failed" })
          .where(eq(gatewayAccounts.id, latest.id));
        return latestStored;
      }
    })
    .finally(() => {
      refreshInFlight.delete(account.id);
    });

  refreshInFlight.set(account.id, task);
  return task;
}

/** In-process rotation cursor keyed by providerId for `round_robin` IP selection. */
const roundRobinCursor = new Map<string, number>();

function selectAccountForStrategy(
  providerId: string,
  strategy: IpStrategy,
  eligible: (typeof gatewayAccounts.$inferSelect)[],
  ipMap: Map<string, EgressIpRow>,
): (typeof gatewayAccounts.$inferSelect) | undefined {
  if (eligible.length === 0) return undefined;

  if (strategy === "least_loaded") {
    return [...eligible].sort((a, b) => {
      if (a.requestsServed !== b.requestsServed) return a.requestsServed - b.requestsServed;
      if (a.rateLimitHits !== b.rateLimitHits) return a.rateLimitHits - b.rateLimitHits;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })[0];
  }

  if (strategy === "round_robin") {
    const sorted = [...eligible].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const cursor = roundRobinCursor.get(providerId) ?? 0;
    const selected = sorted[cursor % sorted.length];
    roundRobinCursor.set(providerId, cursor + 1);
    return selected;
  }

  // `strict_sticky`: keep deterministic order while preferring accounts pinned to an enabled IP.
  return (
    eligible.find((entry) => Boolean(entry.egressIpId && ipMap.get(entry.egressIpId)?.enabled)) ??
    eligible[0]
  );
}

/**
 * The config an adapter needs to build a request. Separate from `loadProviderSettings` because the
 * gateway must not ship every provider's credential into a page payload.
 */
export async function resolveConfig(
  adapter: ProviderAdapter,
  excludeAccountIds?: Set<string>,
): Promise<ResolvedProviderConfig> {
  const db = getDb();
  const env = adapter.config();
  if (!db) {
    return {
      config: env,
      enabled: true,
      accountId: null,
      accountLabel: null,
      egressIp: null,
    };
  }

  const [row] = await db
    .select()
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, adapter.id));
  if (!row) {
    return {
      config: env,
      enabled: true,
      accountId: null,
      accountLabel: null,
      egressIp: null,
    };
  }

  const [accounts, ipRows] = await Promise.all([
    db
      .select()
      .from(gatewayAccounts)
      .where(eq(gatewayAccounts.providerId, adapter.id))
      .orderBy(asc(gatewayAccounts.label), asc(gatewayAccounts.id)),
    db.select().from(egressIps),
  ]);

  const ipMap = new Map<string, EgressIpRow>(ipRows.map((ip) => [ip.id, ip]));
  const eligible = accounts.filter((entry) => {
    if (entry.status !== "enabled") return false;
    if (excludeAccountIds?.has(entry.id)) return false;
    if (row.requireStaticIp) {
      if (!entry.egressIpId) return false;
      const ip = ipMap.get(entry.egressIpId);
      if (!ip || !ip.enabled) return false;
    }
    return true;
  });

  const selectedAccount = selectAccountForStrategy(
    adapter.id,
    row.ipStrategy,
    eligible,
    ipMap,
  );
  const baseUrl = (row.baseUrl !== "" ? row.baseUrl : env.baseUrl).replace(/\/$/, "");
  const envFallbackKey = row.requireStaticIp ? "" : env.apiKey;
  const apiKey = await resolveCredential(baseUrl, selectedAccount, envFallbackKey);

  const ipRow = selectedAccount?.egressIpId ? ipMap.get(selectedAccount.egressIpId) : undefined;
  const egressIp: ResolvedEgressIp | null =
    ipRow && ipRow.enabled
      ? {
          id: ipRow.id,
          label: ipRow.label,
          ipAddress: ipRow.ipAddress,
          mode: ipRow.mode,
          proxyUrl: ipRow.proxyUrlSealed ? open(ipRow.proxyUrlSealed) : null,
        }
      : null;

  return {
    config: {
      baseUrl,
      apiKey,
      headers: env.headers,
    },
    enabled: row.enabled,
    accountId: selectedAccount?.id ?? null,
    accountLabel: selectedAccount?.label ?? null,
    egressIp,
  };
}

export { EMPTY_ACCOUNT };
