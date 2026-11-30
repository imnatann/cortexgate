import { createHash, timingSafeEqual } from "node:crypto";

export type RuntimeEnv = "development" | "staging" | "production";
export type StagingUpstreamMode = "simulated" | "allowlist" | "live";
export type GuardrailStatus = "pass" | "warn" | "block";

export interface GuardrailCheck {
  id: string;
  label: string;
  status: GuardrailStatus;
  summary: string;
  rule: string;
}

export interface PublicEnvSummary {
  env: RuntimeEnv;
  isStaging: boolean;
  isProduction: boolean;
  upstreamMode: StagingUpstreamMode;
  upstreamAllowlist: string[];
  keyPrefix: string;
  maxDepositUsd: number;
  maxAdminAdjustUsd: number;
  maskedDbTarget: string | null;
  noIndex: boolean;
  basicAuthEnabled: boolean;
  requireDatabase: boolean;
  guardrails: GuardrailCheck[];
}

export const STAGING_KEY_PREFIX = "sk-cg-stg-";
export const LIVE_KEY_PREFIX = "sk-cg-live-";
export const DEFAULT_KEY_PREFIX = "sk-cg-";

const DEFAULT_STAGING_MAX_DEPOSIT_USD = 500;
const DEFAULT_STAGING_MAX_ADMIN_ADJUST_USD = 1_000;
const DEFAULT_PROD_MAX_DEPOSIT_USD = 10_000;
const DEFAULT_STAGING_ALLOWLIST = ["127.0.0.1", "localhost", "::1"];

const PROD_NAME_MARKER = /(?:^|[._\-/:])prod(?:uction)?(?:$|[._\-/:])/i;
const STAGING_NAME_MARKER = /(?:^|[._\-/:])(?:staging|stg)(?:$|[._\-/:])/i;

const KNOWN_WEAK_SECRETS = new Set([
  "local-dev-session-secret",
  "test-session-secret",
  "test-encryption-secret",
  "changeme",
  "secret",
  "development",
  "staging",
]);

/**
 * Resolves the active application environment (`development | staging | production`).
 * Uses `CORTEXGATE_ENV` because Next.js hardcodes `NODE_ENV=production` during `next build` and `next start`.
 */
export function getRuntimeEnv(): RuntimeEnv {
  const explicit = (process.env.CORTEXGATE_ENV ?? "").trim().toLowerCase();
  if (explicit === "staging" || explicit === "stg") return "staging";
  if (explicit === "production" || explicit === "prod") return "production";
  if (explicit === "development" || explicit === "dev") return "development";

  return process.env.NODE_ENV === "production" ? "production" : "development";
}

export function isStaging(env: RuntimeEnv = getRuntimeEnv()): boolean {
  return env === "staging";
}

export function isProduction(env: RuntimeEnv = getRuntimeEnv()): boolean {
  return env === "production";
}

export function isRequireDatabaseEnabled(env: RuntimeEnv = getRuntimeEnv()): boolean {
  const flag = (process.env.REQUIRE_DATABASE ?? "").trim().toLowerCase();
  if (flag === "true" || flag === "1") return true;
  if (flag === "false" || flag === "0") return false;
  return env === "staging";
}

/**
 * Resolves outbound LLM policy when running in staging.
 * Defaults to `simulated` so QA/CI traffic never spends real vendor credits by mistake.
 */
export function getStagingUpstreamMode(env: RuntimeEnv = getRuntimeEnv()): StagingUpstreamMode {
  if (env !== "staging") return "live";
  const raw = (process.env.CORTEXGATE_STAGING_UPSTREAM_MODE ?? "simulated").trim().toLowerCase();
  if (raw === "live") return "live";
  if (raw === "allowlist") return "allowlist";
  return "simulated";
}

export function getStagingUpstreamAllowlist(): string[] {
  const extra = (process.env.CORTEXGATE_STAGING_UPSTREAM_ALLOWLIST ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_STAGING_ALLOWLIST, ...extra]));
}

function extractHostname(urlOrHost: string): string {
  const raw = urlOrHost.trim();
  if (!raw) return "";
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^\[|\]$/g, "");
  } catch {
    return raw.toLowerCase().split(":")[0]?.replace(/^\[|\]$/g, "") ?? "";
  }
}

function hostMatchesAllowlist(host: string, patterns: string[]): boolean {
  if (!host) return false;
  for (const pattern of patterns) {
    const clean = pattern.replace(/^\[|\]$/g, "").toLowerCase();
    if (clean === host) return true;
    if (clean.startsWith("*.")) {
      const suffix = clean.slice(1);
      if (host.endsWith(suffix) && host.length > suffix.length) return true;
    }
  }
  return false;
}

/**
 * Enforces staging outbound traffic boundaries before dialing any upstream LLM provider or proxy.
 */
export function isUpstreamHostAllowedInStaging(
  urlOrHost: string,
  env: RuntimeEnv = getRuntimeEnv(),
): { allowed: boolean; host: string; mode: StagingUpstreamMode; reason?: string } {
  const mode = getStagingUpstreamMode(env);
  const host = extractHostname(urlOrHost);
  if (env !== "staging" || mode === "live") {
    return { allowed: true, host, mode };
  }

  if (mode === "simulated") {
    return {
      allowed: false,
      host,
      mode,
      reason: `Staging upstream policy is set to simulated; outbound calls to ${host || "upstream"} are intercepted.`,
    };
  }

  const allowlist = getStagingUpstreamAllowlist();
  if (hostMatchesAllowlist(host, allowlist)) {
    return { allowed: true, host, mode };
  }

  return {
    allowed: false,
    host,
    mode,
    reason: `Host ${host || "(unknown)"} is blocked by the staging upstream allowlist (${allowlist.join(", ")}).`,
  };
}

export function maskDatabaseTarget(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    const dbName = parsed.pathname.replace(/^\/+/, "") || "(default)";
    const port = parsed.port ? `:${parsed.port}` : "";
    return `${parsed.hostname}${port}/${dbName}`;
  } catch {
    return "(unparseable database URL)";
  }
}

export function hasStagingDatabaseMarker(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const dbName = parsed.pathname.replace(/^\/+/, "");
    return STAGING_NAME_MARKER.test(dbName) || STAGING_NAME_MARKER.test(parsed.hostname);
  } catch {
    return STAGING_NAME_MARKER.test(connectionString);
  }
}

/**
 * Prevents staging from ever connecting to a production database (and vice versa).
 */
export function assertDatabaseMatchesEnv(
  connectionString: string,
  env: RuntimeEnv = getRuntimeEnv(),
  options?: { requireStagingMarker?: boolean },
): { ok: true; maskedTarget: string } | { ok: false; reason: string; maskedTarget: string } {
  const maskedTarget = maskDatabaseTarget(connectionString);

  let host = "";
  let dbName = "";
  try {
    const parsed = new URL(connectionString);
    host = parsed.hostname.toLowerCase();
    dbName = parsed.pathname.replace(/^\/+/, "").toLowerCase();
  } catch {
    return {
      ok: false,
      maskedTarget,
      reason: `DATABASE_URL (${maskedTarget}) is not a valid connection URI.`,
    };
  }

  if (env === "staging") {
    if (PROD_NAME_MARKER.test(dbName) || PROD_NAME_MARKER.test(host)) {
      return {
        ok: false,
        maskedTarget,
        reason: `Blocked cross-environment DB connection: staging runtime cannot use production database target (${maskedTarget}).`,
      };
    }
    const strictDb =
      options?.requireStagingMarker ?? process.env.CORTEXGATE_STAGING_STRICT_DB === "true";
    if (strictDb && !hasStagingDatabaseMarker(connectionString)) {
      return {
        ok: false,
        maskedTarget,
        reason: `Blocked unisolated DB target (${maskedTarget}): strict staging requires "staging" or "stg" in the database name or host.`,
      };
    }
  }

  if (env === "production") {
    if (STAGING_NAME_MARKER.test(dbName) || STAGING_NAME_MARKER.test(host)) {
      return {
        ok: false,
        maskedTarget,
        reason: `Blocked cross-environment DB connection: production runtime cannot use staging database target (${maskedTarget}).`,
      };
    }
  }

  return { ok: true, maskedTarget };
}

export function checkStagingSecretHygiene(): {
  ok: boolean;
  sessionSecretStrong: boolean;
  encryptionEnabled: boolean;
  issues: string[];
} {
  const sessionSecret = (
    process.env.CORTEXGATE_SESSION_SECRET ||
    process.env.CORTEXGATE_SECRET ||
    ""
  ).trim();
  const sealSecret = (process.env.CORTEXGATE_SECRET ?? "").trim();
  const issues: string[] = [];

  const sessionSecretStrong =
    sessionSecret.length >= 16 && !KNOWN_WEAK_SECRETS.has(sessionSecret.toLowerCase());
  if (!sessionSecret) {
    issues.push("CORTEXGATE_SESSION_SECRET is missing (console authentication is closed).");
  } else if (sessionSecret.length < 16) {
    issues.push("CORTEXGATE_SESSION_SECRET is shorter than 16 characters.");
  } else if (KNOWN_WEAK_SECRETS.has(sessionSecret.toLowerCase())) {
    issues.push("CORTEXGATE_SESSION_SECRET uses a known default/test placeholder.");
  }

  const encryptionEnabled =
    sealSecret.length >= 16 && !KNOWN_WEAK_SECRETS.has(sealSecret.toLowerCase());
  if (!sealSecret) {
    issues.push("CORTEXGATE_SECRET is unset (provider/proxy credentials store as plaintext).");
  } else if (!encryptionEnabled) {
    issues.push("CORTEXGATE_SECRET is weak or uses a known test placeholder.");
  }

  if (sessionSecret && sealSecret && sessionSecret === sealSecret) {
    issues.push("CORTEXGATE_SESSION_SECRET should be distinct from CORTEXGATE_SECRET.");
  }

  return {
    ok: issues.length === 0,
    sessionSecretStrong,
    encryptionEnabled,
    issues,
  };
}

export function getStagingApiKeyPrefix(env: RuntimeEnv = getRuntimeEnv()): string {
  return env === "staging" ? STAGING_KEY_PREFIX : DEFAULT_KEY_PREFIX;
}

export function isKeyRejectedByEnvironment(
  secret: string,
  env: RuntimeEnv = getRuntimeEnv(),
): { rejected: boolean; reason?: string } {
  if (env === "production" && secret.startsWith(STAGING_KEY_PREFIX)) {
    return {
      rejected: true,
      reason: "Staging API keys (sk-cg-stg-*) are rejected in production.",
    };
  }
  if (env === "staging" && secret.startsWith(LIVE_KEY_PREFIX)) {
    return {
      rejected: true,
      reason: "Live production keys (sk-cg-live-*) are blocked in staging.",
    };
  }
  return { rejected: false };
}

export function getStagingMaxDepositUsd(env: RuntimeEnv = getRuntimeEnv()): number {
  if (env !== "staging") return DEFAULT_PROD_MAX_DEPOSIT_USD;
  const raw = Number(process.env.CORTEXGATE_STAGING_MAX_DEPOSIT_USD ?? DEFAULT_STAGING_MAX_DEPOSIT_USD);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_STAGING_MAX_DEPOSIT_USD;
  return Math.min(5_000, Math.round(raw));
}

export function getStagingMaxAdminAdjustUsd(env: RuntimeEnv = getRuntimeEnv()): number {
  if (env !== "staging") return DEFAULT_PROD_MAX_DEPOSIT_USD;
  const raw = Number(
    process.env.CORTEXGATE_STAGING_MAX_ADMIN_ADJUST_USD ?? DEFAULT_STAGING_MAX_ADMIN_ADJUST_USD,
  );
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_STAGING_MAX_ADMIN_ADJUST_USD;
  return Math.min(5_000, Math.round(raw));
}

function shaDigest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function isStagingBasicAuthEnabled(env: RuntimeEnv = getRuntimeEnv()): boolean {
  if (env !== "staging") return false;
  const creds = (process.env.CORTEXGATE_STAGING_BASIC_AUTH ?? "").trim();
  return creds.includes(":");
}

/**
 * Verifies HTTP Basic Auth against `CORTEXGATE_STAGING_BASIC_AUTH=user:pass` using constant-time hashing.
 * Only enforced when `CORTEXGATE_ENV=staging` and the env credential is non-empty.
 */
export function verifyStagingBasicAuthHeader(
  authorizationHeader: string | null,
  env: RuntimeEnv = getRuntimeEnv(),
): { enabled: boolean; authorized: boolean } {
  if (env !== "staging") return { enabled: false, authorized: true };
  const configured = (process.env.CORTEXGATE_STAGING_BASIC_AUTH ?? "").trim();
  if (!configured || !configured.includes(":")) {
    return { enabled: false, authorized: true };
  }

  const header = (authorizationHeader ?? "").trim();
  if (!header.toLowerCase().startsWith("basic ")) {
    return { enabled: true, authorized: false };
  }

  let decoded = "";
  try {
    decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
  } catch {
    return { enabled: true, authorized: false };
  }

  const expected = shaDigest(configured);
  const actual = shaDigest(decoded);
  return { enabled: true, authorized: timingSafeEqual(expected, actual) };
}

export function evaluateEnvironmentGuardrails(env: RuntimeEnv = getRuntimeEnv()): GuardrailCheck[] {
  const dbUrl = (process.env.DATABASE_URL ?? "").trim();
  const replicaUrl = (process.env.DATABASE_REPLICA_URL ?? "").trim();
  const requireDb = isRequireDatabaseEnabled(env);
  const upstreamMode = getStagingUpstreamMode(env);
  const allowlist = getStagingUpstreamAllowlist();
  const secrets = checkStagingSecretHygiene();
  const maxDeposit = getStagingMaxDepositUsd(env);
  const maxAdjust = getStagingMaxAdminAdjustUsd(env);
  const basicAuthEnabled = isStagingBasicAuthEnabled(env);

  let dbCheck: GuardrailCheck;
  if (!dbUrl) {
    dbCheck = {
      id: "db_isolation",
      label: "Database Isolation",
      status: requireDb ? "block" : "warn",
      summary: requireDb
        ? "DATABASE_URL is missing while database enforcement is active"
        : "No DATABASE_URL configured; running in fixture fallback mode",
      rule: "Staging must connect to a dedicated database, never production.",
    };
  } else {
    const primaryVerdict = assertDatabaseMatchesEnv(dbUrl, env);
    const replicaVerdict = replicaUrl ? assertDatabaseMatchesEnv(replicaUrl, env) : null;
    if (!primaryVerdict.ok) {
      dbCheck = {
        id: "db_isolation",
        label: "Database Isolation",
        status: "block",
        summary: primaryVerdict.reason,
        rule: "Reject production DB targets in staging and staging DB targets in production.",
      };
    } else if (replicaVerdict && !replicaVerdict.ok) {
      dbCheck = {
        id: "db_isolation",
        label: "Database Isolation",
        status: "block",
        summary: replicaVerdict.reason,
        rule: "Read replicas must belong to the same environment as primary.",
      };
    } else if (env === "staging" && !hasStagingDatabaseMarker(dbUrl)) {
      dbCheck = {
        id: "db_isolation",
        label: "Database Isolation",
        status: "warn",
        summary: `Target ${primaryVerdict.maskedTarget} has no "staging" or "stg" name marker`,
        rule: "Name staging databases explicitly (for example cortexgate_staging) and set CORTEXGATE_STAGING_STRICT_DB=true.",
      };
    } else {
      dbCheck = {
        id: "db_isolation",
        label: "Database Isolation",
        status: "pass",
        summary: `Isolated target ${primaryVerdict.maskedTarget}`,
        rule: "Dedicated database verified free of cross-environment markers.",
      };
    }
  }

  const upstreamCheck: GuardrailCheck =
    env !== "staging"
      ? {
          id: "upstream_safety",
          label: "Upstream Egress Guard",
          status: "pass",
          summary: `Active runtime (${env}) permits configured upstream calls`,
          rule: "Production/dev follow configured provider settings and circuit breakers.",
        }
      : upstreamMode === "simulated"
        ? {
            id: "upstream_safety",
            label: "Upstream Egress Guard",
            status: "pass",
            summary: "Simulated mode active; live upstream HTTP spend is blocked",
            rule: "CORTEXGATE_STAGING_UPSTREAM_MODE defaults to simulated in staging.",
          }
        : upstreamMode === "allowlist"
          ? {
              id: "upstream_safety",
              label: "Upstream Egress Guard",
              status: "pass",
              summary: `Allowlist mode active (${allowlist.join(", ")})`,
              rule: "Only explicitly allowlisted mock or sandbox hosts can be dialed.",
            }
          : {
              id: "upstream_safety",
              label: "Upstream Egress Guard",
              status: "warn",
              summary: "Live upstream mode explicitly opted in inside staging",
              rule: "External LLM providers may incur spend; prefer simulated or allowlist.",
            };

  const secretCheck: GuardrailCheck = {
    id: "secret_hygiene",
    label: "Secret & Encryption Hygiene",
    status: !secrets.sessionSecretStrong && !process.env.CORTEXGATE_SESSION_SECRET && !process.env.CORTEXGATE_SECRET
      ? "block"
      : secrets.ok
        ? "pass"
        : "warn",
    summary: secrets.ok ? "Session HMAC and AES-256-GCM sealing keys verified" : secrets.issues[0]!,
    rule: "Use distinct >=16-char CORTEXGATE_SESSION_SECRET and CORTEXGATE_SECRET values per environment.",
  };

  const seoCheck: GuardrailCheck =
    env === "staging"
      ? {
          id: "seo_isolation",
          label: "Search Engine & Crawler Lock",
          status: "pass",
          summary: "robots.txt Disallow: /, meta robots noindex/nofollow, X-Robots-Tag active",
          rule: "Staging must never be indexed by public search engines.",
        }
      : {
          id: "seo_isolation",
          label: "Search Engine & Crawler Lock",
          status: "pass",
          summary: "Public sitemap and indexing follow standard production policy",
          rule: "Non-staging environments advertise standard robots.txt rules.",
        };

  const keyPrefix = getStagingApiKeyPrefix(env);
  const keyCheck: GuardrailCheck = {
    id: "key_isolation",
    label: "API Key Prefix Isolation",
    status: "pass",
    summary:
      env === "staging"
        ? `New keys issue ${keyPrefix}*; production rejects staging keys`
        : `Standard ${keyPrefix}* keys active; sk-cg-stg-* keys rejected`,
    rule: "Staging and production API key prefixes never validate across boundaries.",
  };

  const walletCheck: GuardrailCheck = {
    id: "wallet_cap",
    label: "Wallet & Credit Bounds",
    status: "pass",
    summary:
      env === "staging"
        ? `Top-up cap $${maxDeposit}/tx; admin adjust cap $${maxAdjust}/tx`
        : `Standard top-up limit $${maxDeposit}/tx`,
    rule: "Staging caps sandbox ledger deposits and tags ledger references with stg_dep_.",
  };

  const gateCheck: GuardrailCheck =
    env === "staging"
      ? {
          id: "access_gate",
          label: "Staging Edge Perimeter",
          status: basicAuthEnabled ? "pass" : "warn",
          summary: basicAuthEnabled
            ? "HTTP Basic Auth gate active across staging routes"
            : "CORTEXGATE_STAGING_BASIC_AUTH unset; console session gate active only",
          rule: "Set CORTEXGATE_STAGING_BASIC_AUTH=user:pass before exposing staging publicly.",
        }
      : {
          id: "access_gate",
          label: "Access Perimeter",
          status: "pass",
          summary: "Console login-gated via signed cg_session HMAC cookie",
          rule: "All write actions re-verify session and tenant ownership in DB.",
        };

  const requireDbCheck: GuardrailCheck = {
    id: "require_database",
    label: "Fail-Closed Health Mode",
    status: requireDb ? "pass" : env === "staging" ? "warn" : "pass",
    summary: requireDb
      ? "REQUIRE_DATABASE active (/api/health returns 503 if DB is unreachable)"
      : "Fixture fallback allowed when DATABASE_URL is absent",
    rule: "Staging and production load balancers rely on fail-closed /api/health checks.",
  };

  return [
    dbCheck,
    upstreamCheck,
    secretCheck,
    keyCheck,
    walletCheck,
    seoCheck,
    gateCheck,
    requireDbCheck,
  ];
}

export function getPublicEnvSummary(env: RuntimeEnv = getRuntimeEnv()): PublicEnvSummary {
  const dbUrl = (process.env.DATABASE_URL ?? "").trim();
  return {
    env,
    isStaging: env === "staging",
    isProduction: env === "production",
    upstreamMode: getStagingUpstreamMode(env),
    upstreamAllowlist: env === "staging" ? getStagingUpstreamAllowlist() : [],
    keyPrefix: getStagingApiKeyPrefix(env),
    maxDepositUsd: getStagingMaxDepositUsd(env),
    maxAdminAdjustUsd: getStagingMaxAdminAdjustUsd(env),
    maskedDbTarget: dbUrl ? maskDatabaseTarget(dbUrl) : null,
    noIndex: env === "staging",
    basicAuthEnabled: isStagingBasicAuthEnabled(env),
    requireDatabase: isRequireDatabaseEnabled(env),
    guardrails: evaluateEnvironmentGuardrails(env),
  };
}
