import { asc, eq } from "drizzle-orm";
import { open, seal } from "@/lib/crypto";
import { getDb } from "@/lib/db/queries";
import {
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
};

function toAccountView(row: typeof gatewayAccounts.$inferSelect): AccountView {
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
 * One query per table, then join in memory: the three tables are small and this keeps the loader to
 * three round trips instead of a per-provider fan-out.
 */
export async function loadProviderSettings(): Promise<ProviderSettings[]> {
  const db = getDb();
  if (!db) return PROVIDERS.map(fromEnv);

  const [providers, accounts, models] = await Promise.all([
    db.select().from(gatewayProviders).orderBy(asc(gatewayProviders.id)),
    db.select().from(gatewayAccounts).orderBy(asc(gatewayAccounts.label), asc(gatewayAccounts.id)),
    db.select().from(gatewayProviderModels).orderBy(asc(gatewayProviderModels.modelId)),
  ]);

  return PROVIDERS.map((adapter) => {
    const env = adapter.config();
    const row = providers.find((entry) => entry.id === adapter.id);
    if (!row) return fromEnv(adapter);

    const ownAccounts = accounts.filter((entry) => entry.providerId === adapter.id);
    const enabledAccount = ownAccounts.find((entry) => entry.status === "enabled");
    const baseUrl = (row.baseUrl !== "" ? row.baseUrl : env.baseUrl).replace(/\/$/, "");
    // A database account wins over the env key: the UI is the source of truth once a row exists.
    const credential = enabledAccount?.credential ?? env.apiKey;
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
      accounts: ownAccounts.map(toAccountView),
      models: models.filter((entry) => entry.providerId === adapter.id).map(toModelView),
      configured,
      source: enabledAccount ? "database" : env.apiKey !== "" ? "env" : "none",
      missing: missingOf(baseUrl, credential, row.enabled),
      envPrefix: adapter.envPrefix,
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

/** Refresh this far ahead of expiry, so a token does not expire mid-request. */
const REFRESH_SKEW_MS = 60_000;

/**
 * The credential a request must send. An account with an expiry and a refresh token is refreshed
 * here, once per request; every other account is returned as stored. A failed refresh marks the
 * account invalid and still returns the stale credential, so the upstream's own 401 is what the
 * caller sees instead of an empty key.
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

  const db = getDb();
  if (!db) return stored;

  try {
    const refreshed = await refreshAccessToken(baseUrl, open(account.refreshToken));
    await db
      .update(gatewayAccounts)
      .set({
        credential: seal(refreshed.credential),
        refreshToken: refreshed.refreshToken === "" ? null : seal(refreshed.refreshToken),
        expiresAt: refreshed.expiresAt === null ? null : new Date(refreshed.expiresAt),
        lastChecked: "refreshed just now",
      })
      .where(eq(gatewayAccounts.id, account.id));
    return refreshed.credential;
  } catch {
    await db
      .update(gatewayAccounts)
      .set({ status: "invalid", lastChecked: "refresh failed" })
      .where(eq(gatewayAccounts.id, account.id));
    return stored;
  }
}

/**
 * The config an adapter needs to build a request. Separate from `loadProviderSettings` because the
 * gateway must not ship every provider's credential into a page payload.
 */
export async function resolveConfig(
  adapter: ProviderAdapter,
): Promise<{ config: ProviderConfig; enabled: boolean }> {
  const db = getDb();
  const env = adapter.config();
  if (!db) return { config: env, enabled: true };

  const [row] = await db
    .select()
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, adapter.id));
  if (!row) return { config: env, enabled: true };

  const accounts = await db
    .select()
    .from(gatewayAccounts)
    .where(eq(gatewayAccounts.providerId, adapter.id))
    .orderBy(asc(gatewayAccounts.label), asc(gatewayAccounts.id));
  const enabledAccount = accounts.find((entry) => entry.status === "enabled");
  const baseUrl = (row.baseUrl !== "" ? row.baseUrl : env.baseUrl).replace(/\/$/, "");

  return {
    config: {
      baseUrl,
      apiKey: await resolveCredential(baseUrl, enabledAccount, env.apiKey),
      headers: env.headers,
    },
    enabled: row.enabled,
  };
}

export { EMPTY_ACCOUNT };
