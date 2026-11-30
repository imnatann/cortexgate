"use server";

import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { and, asc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin, type AuthenticatedSession } from "@/lib/auth-guard";
import { open, seal } from "@/lib/crypto";
import type { EgressIpMode, IpStrategy } from "@/lib/data";
import { getDb, invalidateConsoleCache } from "@/lib/db/queries";
import { pgError } from "@/lib/db/errors";
import { isUpstreamHostAllowedInStaging } from "@/lib/env";
import {
  auditLogs,
  egressIps,
  gatewayAccounts,
  gatewayProviderModels,
  gatewayProviders,
} from "@/lib/db/schema";
import {
  invalidateEgressDispatcher,
  pickLeastUsedIpForProvider,
  probeEgressIpConnectivity,
  validatedProxyUrl,
} from "@/lib/providers/egress";
import { pollDeviceFlow, startDeviceFlow } from "@/lib/providers/oauth";
import { getProvider } from "@/lib/providers/registry";
import { countActiveAccountsOnIp } from "@/lib/providers/settings";

type Db = NonNullable<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface ProviderActionResult {
  ok: boolean;
  error?: string;
}

class ActionDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionDomainError";
  }
}

function asActionError(error: unknown, fallback = "Operation failed."): ProviderActionResult {
  const pg = pgError(error);
  if (pg.code === "23505" && pg.constraint === "egress_ips_ip_address_idx") {
    return { ok: false, error: "Static IP address already exists in the egress pool." };
  }
  if (error instanceof Error && error.message) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: fallback };
}

function db(): Db {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

// Optional numeric form field: absent/blank/non-positive means "leave untouched".
function optionalNumber(formData: FormData, name: string): number | null {
  const raw = field(formData, name);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// Trust boundary: an operator must not aim an upstream base URL at an internal address.
function validatedBaseUrl(raw: string): string | null {
  if (!raw) return "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname;
  const blocked = host.startsWith("[")
    ? host === "[::1]" || /^\[(fc|fd|fe80)/.test(host)
    : host === "localhost" ||
      host.endsWith(".local") ||
      /^(10\.|127\.|192\.168\.|169\.254\.|0\.)/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  return blocked ? null : raw.replace(/\/$/, "");
}

function newAccountId(): string {
  return `acct_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function newEgressIpId(): string {
  return `ip_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function newAuditId(): string {
  return `aud_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function accountRow(
  providerId: string,
  label: string,
  credential: string,
  egressIpId: string | null,
) {
  return {
    id: newAccountId(),
    providerId,
    label,
    credential,
    // A pasted token has no expiry and no refresh token: it never refreshes.
    refreshToken: null,
    expiresAt: null,
    status: "enabled" as const,
    plan: "Manual",
    usageNote: "not synced yet",
    earningsMicros: 0,
    lastChecked: "never",
    createdAt: today(),
    egressIpId,
  };
}

async function writeAudit(
  executor: Db | Tx,
  session: AuthenticatedSession,
  action: string,
  targetType: string,
  targetId: string,
  detail: Record<string, unknown> = {},
): Promise<void> {
  await executor.insert(auditLogs).values({
    id: newAuditId(),
    actorUserId: session.userId,
    actorEmail: session.email,
    actorRole: session.role,
    action,
    targetType,
    targetId,
    detail,
  });
}

function revalidateProviderViews(): void {
  invalidateConsoleCache("providers");
  try {
    revalidatePath("/providers");
    revalidatePath("/admin");
  } catch {
    /* ignore outside Next.js request runtime */
  }
}

async function countGlobalActiveAccountsOnIp(
  txOrDb: Db | Tx,
  egressIpId: string,
  excludeAccountId?: string,
): Promise<number> {
  const conditions = [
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
 * Acquires the `(providerId, egressIpId)` advisory xact lock and verifies both per-provider
 * (`maxAccountsPerIp`) and global (`maxAccountsGlobal`) static IP capacity.
 */
async function assertIpSlotAvailable(
  tx: Tx,
  providerId: string,
  egressIpId: string,
  excludeAccountId?: string,
) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_cap:${providerId}:${egressIpId}`}))`,
  );

  const [[providerRow], [ipRow]] = await Promise.all([
    tx.select().from(gatewayProviders).where(eq(gatewayProviders.id, providerId)).limit(1),
    tx.select().from(egressIps).where(eq(egressIps.id, egressIpId)).limit(1),
  ]);

  if (!providerRow) throw new ActionDomainError(`Unknown provider: ${providerId}`);
  if (!ipRow) throw new ActionDomainError(`Unknown Static IP: ${egressIpId}`);

  const used = await countActiveAccountsOnIp(tx, providerId, egressIpId, excludeAccountId);
  if (used >= providerRow.maxAccountsPerIp) {
    throw new ActionDomainError(
      `IP ${ipRow.label} already has ${used}/${providerRow.maxAccountsPerIp} active accounts for ${providerRow.label}.`,
    );
  }

  const globalUsed = await countGlobalActiveAccountsOnIp(tx, egressIpId, excludeAccountId);
  if (globalUsed >= ipRow.maxAccountsGlobal) {
    throw new ActionDomainError(
      `IP ${ipRow.label} reached its global limit (${globalUsed}/${ipRow.maxAccountsGlobal} active accounts).`,
    );
  }

  return { providerRow, ipRow, used, globalUsed };
}

export async function addAccount(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  const label = field(formData, "label");
  const credential = field(formData, "credential");
  const requestedIpId = field(formData, "egressIpId");

  if (!providerId) return { ok: false, error: "Missing providerId." };
  if (!label || !credential) {
    return { ok: false, error: "Account label and credential are required." };
  }

  try {
    await db().transaction(async (tx) => {
      const [providerRow] = await tx
        .select()
        .from(gatewayProviders)
        .where(eq(gatewayProviders.id, providerId))
        .limit(1);
      if (!providerRow) throw new ActionDomainError(`Unknown provider: ${providerId}`);

      let assignedIpId: string | null = requestedIpId || null;

      if (assignedIpId) {
        await assertIpSlotAvailable(tx, providerId, assignedIpId);
      } else if (providerRow.requireStaticIp) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_assign:${providerId}`}))`);
        const picked = await pickLeastUsedIpForProvider(
          tx,
          providerId,
          providerRow.maxAccountsPerIp,
        );
        if (!picked) {
          throw new ActionDomainError(
            `${providerRow.label} requires a Static IP, and no enabled Static IP has free capacity (cap ${providerRow.maxAccountsPerIp}/IP).`,
          );
        }
        await assertIpSlotAvailable(tx, providerId, picked.id);
        assignedIpId = picked.id;
      }

      const row = accountRow(providerId, label, seal(credential), assignedIpId);
      await tx.insert(gatewayAccounts).values(row);

      await writeAudit(tx, session, "account.create", "gateway_account", row.id, {
        providerId,
        label,
        egressIpId: assignedIpId,
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not add account.");
  }
}

const BULK_SHAPES =
  'an array of credential strings, an array of { credential } or { accessToken } objects, a single object, or { "accounts": [...] }';

function bulkEntries(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object") {
    const accounts = (parsed as { accounts?: unknown }).accounts;
    if (Array.isArray(accounts)) return accounts;
    return [parsed];
  }
  return [];
}

function credentialOf(entry: unknown): string {
  if (typeof entry === "string") return entry.trim();
  if (entry && typeof entry === "object") {
    if ("credential" in entry && typeof entry.credential === "string")
      return entry.credential.trim();
    if ("accessToken" in entry && typeof entry.accessToken === "string")
      return entry.accessToken.trim();
  }
  return "";
}

export async function bulkAddAccounts(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  const payload = field(formData, "payload");
  const requestedIpId = field(formData, "egressIpId");
  const autoBalance = field(formData, "autoBalance") === "on";

  if (!providerId) return { ok: false, error: "Missing providerId." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return {
      ok: false,
      error: `Could not parse bulk import payload as JSON. Expected ${BULK_SHAPES}.`,
    };
  }

  const credentials = bulkEntries(parsed)
    .map(credentialOf)
    .filter((credential) => credential.length > 0 && credential.length <= 512)
    .slice(0, 50);

  if (credentials.length === 0) {
    revalidateProviderViews();
    return { ok: true };
  }

  try {
    await db().transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_assign:${providerId}`}))`);

      const [providerRow] = await tx
        .select()
        .from(gatewayProviders)
        .where(eq(gatewayProviders.id, providerId))
        .limit(1);
      if (!providerRow) throw new ActionDomainError(`Unknown provider: ${providerId}`);

      const stored = await tx
        .select({ credential: gatewayAccounts.credential })
        .from(gatewayAccounts)
        .where(eq(gatewayAccounts.providerId, providerId));
      const seen = new Set(stored.map((row) => open(row.credential)));

      const uniqueCredentials: string[] = [];
      for (const credential of credentials) {
        if (seen.has(credential)) continue;
        seen.add(credential);
        uniqueCredentials.push(credential);
      }

      if (uniqueCredentials.length === 0) return;

      const assignedIps: Array<string | null> = [];

      if (!autoBalance && requestedIpId) {
        const { ipRow, used, globalUsed } = await assertIpSlotAvailable(
          tx,
          providerId,
          requestedIpId,
        );
        const remaining = Math.min(
          providerRow.maxAccountsPerIp - used,
          ipRow.maxAccountsGlobal - globalUsed,
        );
        if (uniqueCredentials.length > remaining) {
          throw new ActionDomainError(
            `IP ${ipRow.label} only has ${Math.max(0, remaining)} free slots (${used}/${providerRow.maxAccountsPerIp} used for ${providerRow.label}); cannot import ${uniqueCredentials.length} accounts.`,
          );
        }
        for (let i = 0; i < uniqueCredentials.length; i += 1) {
          assignedIps.push(requestedIpId);
        }
      } else if (autoBalance || providerRow.requireStaticIp) {
        const candidateIps = await tx
          .select()
          .from(egressIps)
          .where(and(eq(egressIps.enabled, true), ne(egressIps.healthStatus, "offline")))
          .orderBy(asc(egressIps.id));

        for (const ip of candidateIps) {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_cap:${providerId}:${ip.id}`}))`,
          );
        }

        const [providerCounts, globalCounts] = await Promise.all([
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

        const providerCountMap = new Map(
          providerCounts
            .filter((r): r is { egressIpId: string; used: number } => Boolean(r.egressIpId))
            .map((r) => [r.egressIpId, Number(r.used)]),
        );
        const globalCountMap = new Map(
          globalCounts
            .filter((r): r is { egressIpId: string; used: number } => Boolean(r.egressIpId))
            .map((r) => [r.egressIpId, Number(r.used)]),
        );

        const slots = candidateIps.map((ip) => ({
          ip,
          providerUsed: providerCountMap.get(ip.id) ?? 0,
          globalUsed: globalCountMap.get(ip.id) ?? 0,
        }));

        const totalFree = slots.reduce(
          (sum, s) =>
            sum +
            Math.max(
              0,
              Math.min(
                providerRow.maxAccountsPerIp - s.providerUsed,
                s.ip.maxAccountsGlobal - s.globalUsed,
              ),
            ),
          0,
        );

        if (uniqueCredentials.length > totalFree) {
          throw new ActionDomainError(
            `Insufficient Static IP capacity for ${providerRow.label}: ${uniqueCredentials.length} accounts requested, but only ${totalFree} free slots remain across enabled Static IPs (max ${providerRow.maxAccountsPerIp}/IP).`,
          );
        }

        for (let i = 0; i < uniqueCredentials.length; i += 1) {
          const eligible = slots
            .filter(
              (s) =>
                s.providerUsed < providerRow.maxAccountsPerIp &&
                s.globalUsed < s.ip.maxAccountsGlobal,
            )
            .sort((a, b) => {
              const aHealth = a.ip.healthStatus === "healthy" ? 0 : 1;
              const bHealth = b.ip.healthStatus === "healthy" ? 0 : 1;
              if (aHealth !== bHealth) return aHealth - bHealth;
              if (a.providerUsed !== b.providerUsed) return a.providerUsed - b.providerUsed;
              if (a.globalUsed !== b.globalUsed) return a.globalUsed - b.globalUsed;
              return a.ip.label.localeCompare(b.ip.label);
            });

          const chosen = eligible[0];
          if (!chosen) {
            throw new ActionDomainError(
              `Insufficient Static IP capacity for ${providerRow.label} while distributing batch.`,
            );
          }
          chosen.providerUsed += 1;
          chosen.globalUsed += 1;
          assignedIps.push(chosen.ip.id);
        }
      } else {
        for (let i = 0; i < uniqueCredentials.length; i += 1) {
          assignedIps.push(null);
        }
      }

      const rows = uniqueCredentials.map((credential, index) =>
        accountRow(
          providerId,
          `Bulk import ${index + 1}`,
          seal(credential),
          assignedIps[index] ?? null,
        ),
      );

      await tx.insert(gatewayAccounts).values(rows);

      await writeAudit(tx, session, "account.bulk_create", "gateway_provider", providerId, {
        importedCount: rows.length,
        autoBalance,
        requestedIpId: requestedIpId || null,
        assignedIpIds: Array.from(new Set(assignedIps.filter(Boolean))),
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not bulk import accounts.");
  }
}

export async function setAccountStatus(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  const status = field(formData, "status");

  if (!id || (status !== "enabled" && status !== "disabled")) {
    return { ok: false, error: "Invalid account status update." };
  }

  try {
    await db().transaction(async (tx) => {
      const [acct] = await tx
        .select()
        .from(gatewayAccounts)
        .where(eq(gatewayAccounts.id, id))
        .limit(1);
      if (!acct) throw new ActionDomainError("Account not found.");

      if (status === "enabled" && acct.egressIpId) {
        await assertIpSlotAvailable(tx, acct.providerId, acct.egressIpId, acct.id);
      }

      await tx.update(gatewayAccounts).set({ status }).where(eq(gatewayAccounts.id, id));

      await writeAudit(tx, session, "account.status", "gateway_account", id, {
        providerId: acct.providerId,
        label: acct.label,
        previousStatus: acct.status,
        status,
        egressIpId: acct.egressIpId,
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not update account status.");
  }
}

export async function deleteAccount(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  if (!id) return { ok: false, error: "Missing account id." };

  try {
    await db().transaction(async (tx) => {
      const [acct] = await tx
        .select()
        .from(gatewayAccounts)
        .where(eq(gatewayAccounts.id, id))
        .limit(1);
      if (!acct) return;

      await tx.delete(gatewayAccounts).where(eq(gatewayAccounts.id, id));

      await writeAudit(tx, session, "account.delete", "gateway_account", id, {
        providerId: acct.providerId,
        label: acct.label,
        egressIpId: acct.egressIpId,
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not delete account.");
  }
}

export async function saveProviderSettings(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  const baseUrl = validatedBaseUrl(field(formData, "baseUrl"));
  const askPct = optionalNumber(formData, "askPct");
  const maxConcurrent = optionalNumber(formData, "maxConcurrent");
  const maxAccountsPerIp = optionalNumber(formData, "maxAccountsPerIp");
  const rawStrategy = field(formData, "ipStrategy");
  const hasRequireStaticIp = formData.has("requireStaticIp");
  const requireStaticIp = formData.get("requireStaticIp") === "on";

  if (!providerId) return { ok: false, error: "Missing providerId." };
  if (baseUrl === null) {
    return {
      ok: false,
      error: "Base URL must be a valid public http:// or https:// URL (or empty to inherit env).",
    };
  }

  let validatedStrategy: IpStrategy | undefined;
  if (rawStrategy) {
    if (
      rawStrategy !== "strict_sticky" &&
      rawStrategy !== "round_robin" &&
      rawStrategy !== "least_loaded"
    ) {
      return { ok: false, error: "Invalid IP routing strategy." };
    }
    validatedStrategy = rawStrategy;
  }

  const updateSet = {
    baseUrl,
    enabled: formData.get("enabled") === "on",
    ...(askPct === null ? {} : { askPct: clamp(askPct, 50, 99.9) }),
    ...(maxConcurrent === null
      ? {}
      : { maxConcurrent: Math.round(clamp(maxConcurrent, 1, 64)) }),
    ...(maxAccountsPerIp === null
      ? {}
      : { maxAccountsPerIp: Math.round(clamp(maxAccountsPerIp, 1, 50)) }),
    ...(hasRequireStaticIp ? { requireStaticIp } : {}),
    ...(validatedStrategy ? { ipStrategy: validatedStrategy } : {}),
    updatedAt: new Date(),
  };

  try {
    await db().transaction(async (tx) => {
      const [updated] = await tx
        .update(gatewayProviders)
        .set(updateSet)
        .where(eq(gatewayProviders.id, providerId))
        .returning({ id: gatewayProviders.id });

      if (!updated) throw new ActionDomainError(`Unknown provider: ${providerId}`);

      await writeAudit(tx, session, "provider.settings", "gateway_provider", providerId, {
        enabled: updateSet.enabled,
        hasCustomBaseUrl: baseUrl !== "",
        ...(askPct !== null ? { askPct: updateSet.askPct } : {}),
        ...(maxConcurrent !== null ? { maxConcurrent: updateSet.maxConcurrent } : {}),
        ...(maxAccountsPerIp !== null ? { maxAccountsPerIp: updateSet.maxAccountsPerIp } : {}),
        ...(hasRequireStaticIp ? { requireStaticIp } : {}),
        ...(validatedStrategy ? { ipStrategy: validatedStrategy } : {}),
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not save provider settings.");
  }
}

export async function saveModelSettings(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  const modelId = field(formData, "modelId");
  const askPct = optionalNumber(formData, "askPct");

  if (!providerId || !modelId) {
    throw new Error("Missing providerId or modelId.");
  }

  const serving = formData.get("serving") === "on";
  const clampedAsk = askPct === null ? undefined : clamp(askPct, 50, 99.9);

  await db().transaction(async (tx) => {
    await tx
      .update(gatewayProviderModels)
      .set({
        serving,
        ...(clampedAsk === undefined ? {} : { askPct: clampedAsk }),
      })
      .where(
        and(
          eq(gatewayProviderModels.providerId, providerId),
          eq(gatewayProviderModels.modelId, modelId),
        ),
      );

    await writeAudit(
      tx,
      session,
      "provider_model.settings",
      "gateway_provider_model",
      `${providerId}:${modelId}`,
      {
        providerId,
        modelId,
        serving,
        ...(clampedAsk !== undefined ? { askPct: clampedAsk } : {}),
      },
    );
  });

  revalidateProviderViews();
}

// Sign-in is CodeBuddy-only; other providers still need a pasted credential.
async function providerBaseUrl(providerId: string): Promise<string> {
  const adapter = getProvider(providerId);
  if (!adapter) throw new Error(`Unknown provider: ${providerId}`);

  const [row] = await db()
    .select({ baseUrl: gatewayProviders.baseUrl })
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, providerId));
  const stored = row?.baseUrl?.replace(/\/$/, "") ?? "";
  if (stored) return stored;

  const env = (process.env[`${adapter.envPrefix}_BASE_URL`] ?? "").replace(/\/$/, "");
  if (env) return env;

  throw new Error(
    `No base URL for ${adapter.label}. Set it in provider settings or ${adapter.envPrefix}_BASE_URL.`,
  );
}

export async function startConnect(formData: FormData): Promise<string> {
  await requireAdmin();
  const providerId = field(formData, "providerId");
  const baseUrl = await providerBaseUrl(providerId);
  const verdict = isUpstreamHostAllowedInStaging(baseUrl);
  if (!verdict.allowed) {
    throw new Error(verdict.reason ?? "Blocked by staging outbound guardrail.");
  }
  const flow = await startDeviceFlow(baseUrl);
  return flow.authUrl;
}

export async function finishConnect(formData: FormData): Promise<string> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  const state = field(formData, "state");
  if (!providerId || !state) throw new Error("Missing providerId or state.");

  const baseUrl = await providerBaseUrl(providerId);
  const verdict = isUpstreamHostAllowedInStaging(baseUrl);
  if (!verdict.allowed) {
    throw new Error(verdict.reason ?? "Blocked by staging outbound guardrail.");
  }

  const result = await pollDeviceFlow(baseUrl, state);
  if (!result) return "waiting";

  // The state is the idempotency key: a second poll for the same sign-in reuses its account id.
  const id = `acct_${createHash("sha256")
    .update(`${providerId}:${state}`)
    .digest("hex")
    .slice(0, 12)}`;

  await db().transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: gatewayAccounts.id })
      .from(gatewayAccounts)
      .where(eq(gatewayAccounts.id, id))
      .limit(1);
    if (existing) return;

    const [providerRow] = await tx
      .select()
      .from(gatewayProviders)
      .where(eq(gatewayProviders.id, providerId))
      .limit(1);

    let assignedIpId: string | null = null;
    if (providerRow?.requireStaticIp) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_assign:${providerId}`}))`);
      const picked = await pickLeastUsedIpForProvider(
        tx,
        providerId,
        providerRow.maxAccountsPerIp,
      );
      if (!picked) {
        throw new Error(
          `${providerRow.label} requires a Static IP and no enabled IP has free capacity.`,
        );
      }
      await assertIpSlotAvailable(tx, providerId, picked.id);
      assignedIpId = picked.id;
    }

    await tx
      .insert(gatewayAccounts)
      .values({
        id,
        providerId,
        label: "Connected account",
        credential: seal(result.credential),
        refreshToken: result.refreshToken === "" ? null : seal(result.refreshToken),
        expiresAt: result.expiresAt === null ? null : new Date(result.expiresAt),
        status: "enabled",
        plan: "OAuth",
        usageNote: "not synced yet",
        earningsMicros: 0,
        lastChecked: "never",
        createdAt: today(),
        egressIpId: assignedIpId,
      })
      .onConflictDoNothing();

    await writeAudit(tx, session, "account.oauth_connect", "gateway_account", id, {
      providerId,
      egressIpId: assignedIpId,
    });
  });

  revalidateProviderViews();
  return "connected";
}

/** Pins an account onto a Static IP (or unassigns when `egressIpId` is empty) under advisory lock. */
export async function assignAccountIp(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const accountId = field(formData, "accountId");
  const egressIpId = field(formData, "egressIpId") || null;

  if (!accountId) return { ok: false, error: "Missing accountId." };

  try {
    await db().transaction(async (tx) => {
      const [acct] = await tx
        .select()
        .from(gatewayAccounts)
        .where(eq(gatewayAccounts.id, accountId))
        .limit(1);
      if (!acct) throw new ActionDomainError("Account not found.");

      if (egressIpId) {
        if (acct.status !== "disabled") {
          await assertIpSlotAvailable(tx, acct.providerId, egressIpId, acct.id);
        } else {
          const [ipRow] = await tx
            .select({ id: egressIps.id })
            .from(egressIps)
            .where(eq(egressIps.id, egressIpId))
            .limit(1);
          if (!ipRow) throw new ActionDomainError(`Unknown Static IP: ${egressIpId}`);
        }
      }

      await tx
        .update(gatewayAccounts)
        .set({ egressIpId })
        .where(eq(gatewayAccounts.id, accountId));

      await writeAudit(tx, session, "account.assign_ip", "gateway_account", accountId, {
        providerId: acct.providerId,
        label: acct.label,
        previousIpId: acct.egressIpId,
        egressIpId,
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not assign Static IP.");
  }
}

/** Spreads unassigned non-disabled accounts across healthy enabled IPs up to `maxAccountsPerIp`. */
export async function autoBalanceProviderIps(
  formData: FormData,
): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  if (!providerId) return { ok: false, error: "Missing providerId." };

  try {
    await db().transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_assign:${providerId}`}))`);

      const [providerRow] = await tx
        .select()
        .from(gatewayProviders)
        .where(eq(gatewayProviders.id, providerId))
        .limit(1);
      if (!providerRow) throw new ActionDomainError(`Unknown provider: ${providerId}`);

      const unassigned = await tx
        .select()
        .from(gatewayAccounts)
        .where(
          and(
            eq(gatewayAccounts.providerId, providerId),
            isNull(gatewayAccounts.egressIpId),
            ne(gatewayAccounts.status, "disabled"),
          ),
        )
        .orderBy(asc(gatewayAccounts.label), asc(gatewayAccounts.id));

      if (unassigned.length === 0) return;

      const candidateIps = await tx
        .select()
        .from(egressIps)
        .where(and(eq(egressIps.enabled, true), ne(egressIps.healthStatus, "offline")))
        .orderBy(asc(egressIps.id));

      for (const ip of candidateIps) {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${`ip_cap:${providerId}:${ip.id}`}))`,
        );
      }

      const [providerCounts, globalCounts] = await Promise.all([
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

      const providerCountMap = new Map(
        providerCounts
          .filter((r): r is { egressIpId: string; used: number } => Boolean(r.egressIpId))
          .map((r) => [r.egressIpId, Number(r.used)]),
      );
      const globalCountMap = new Map(
        globalCounts
          .filter((r): r is { egressIpId: string; used: number } => Boolean(r.egressIpId))
          .map((r) => [r.egressIpId, Number(r.used)]),
      );

      const slots = candidateIps.map((ip) => ({
        ip,
        providerUsed: providerCountMap.get(ip.id) ?? 0,
        globalUsed: globalCountMap.get(ip.id) ?? 0,
      }));

      const totalFree = slots.reduce(
        (sum, s) =>
          sum +
          Math.max(
            0,
            Math.min(
              providerRow.maxAccountsPerIp - s.providerUsed,
              s.ip.maxAccountsGlobal - s.globalUsed,
            ),
          ),
        0,
      );

      if (totalFree === 0) {
        throw new ActionDomainError(
          `No free Static IP slots available for ${providerRow.label} (cap ${providerRow.maxAccountsPerIp}/IP).`,
        );
      }

      const assignments: Array<{ accountId: string; egressIpId: string }> = [];
      for (const acct of unassigned) {
        const eligible = slots
          .filter(
            (s) =>
              s.providerUsed < providerRow.maxAccountsPerIp &&
              s.globalUsed < s.ip.maxAccountsGlobal,
          )
          .sort((a, b) => {
            const aHealth = a.ip.healthStatus === "healthy" ? 0 : 1;
            const bHealth = b.ip.healthStatus === "healthy" ? 0 : 1;
            if (aHealth !== bHealth) return aHealth - bHealth;
            if (a.providerUsed !== b.providerUsed) return a.providerUsed - b.providerUsed;
            if (a.globalUsed !== b.globalUsed) return a.globalUsed - b.globalUsed;
            return a.ip.label.localeCompare(b.ip.label);
          });

        const chosen = eligible[0];
        if (!chosen) break;

        chosen.providerUsed += 1;
        chosen.globalUsed += 1;

        await tx
          .update(gatewayAccounts)
          .set({ egressIpId: chosen.ip.id })
          .where(eq(gatewayAccounts.id, acct.id));

        assignments.push({ accountId: acct.id, egressIpId: chosen.ip.id });
      }

      await writeAudit(tx, session, "provider.autobalance_ips", "gateway_provider", providerId, {
        assignedCount: assignments.length,
        remainingUnassigned: unassigned.length - assignments.length,
        assignments,
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not auto-balance Static IPs.");
  }
}

/** Registers a new Static IP in the outbound egress pool. Proxy URLs are sealed at rest. */
export async function createEgressIp(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const label = field(formData, "label");
  const ipAddress = field(formData, "ipAddress");
  const region = field(formData, "region") || "global";
  const rawMode = field(formData, "mode") || "proxy_url";
  const rawProxyUrl = field(formData, "proxyUrl");
  const maxGlobalRaw = optionalNumber(formData, "maxAccountsGlobal");
  const notes = field(formData, "notes");

  if (!label) return { ok: false, error: "Static IP label is required." };
  if (!ipAddress || isIP(ipAddress) === 0) {
    return { ok: false, error: "Enter a valid IPv4 or IPv6 address." };
  }
  if (rawMode !== "proxy_url" && rawMode !== "local_interface") {
    return { ok: false, error: "Transport mode must be proxy_url or local_interface." };
  }

  const mode: EgressIpMode = rawMode;
  let proxyUrlSealed: string | null = null;
  if (mode === "proxy_url") {
    try {
      const cleanUrl = validatedProxyUrl(rawProxyUrl);
      proxyUrlSealed = seal(cleanUrl);
    } catch (error) {
      return asActionError(error, "Invalid proxy URL.");
    }
  }

  const maxAccountsGlobal =
    maxGlobalRaw === null ? 10 : Math.round(clamp(maxGlobalRaw, 1, 100));
  const id = newEgressIpId();

  try {
    await db().transaction(async (tx) => {
      const [dup] = await tx
        .select({ id: egressIps.id })
        .from(egressIps)
        .where(eq(egressIps.ipAddress, ipAddress))
        .limit(1);
      if (dup) {
        throw new ActionDomainError(`Static IP ${ipAddress} already exists in the egress pool.`);
      }

      await tx.insert(egressIps).values({
        id,
        label,
        ipAddress,
        region,
        mode,
        proxyUrlSealed,
        maxAccountsGlobal,
        enabled: true,
        healthStatus: "healthy",
        lastLatencyMs: null,
        lastCheckedAt: null,
        notes,
        createdAt: today(),
      });

      await writeAudit(tx, session, "egress_ip.create", "egress_ip", id, {
        label,
        ipAddress,
        region,
        mode,
        maxAccountsGlobal,
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not add Static IP.");
  }
}

/** Enables or pauses a Static IP in the outbound egress pool. */
export async function toggleEgressIp(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  const enabledRaw = field(formData, "enabled");

  if (!id || (enabledRaw !== "true" && enabledRaw !== "false")) {
    return { ok: false, error: "Invalid egress IP toggle parameters." };
  }
  const enabled = enabledRaw === "true";

  try {
    await db().transaction(async (tx) => {
      const [row] = await tx
        .update(egressIps)
        .set({ enabled })
        .where(eq(egressIps.id, id))
        .returning({
          id: egressIps.id,
          label: egressIps.label,
          ipAddress: egressIps.ipAddress,
        });
      if (!row) throw new ActionDomainError("Static IP not found.");

      await writeAudit(tx, session, "egress_ip.toggle", "egress_ip", id, {
        label: row.label,
        ipAddress: row.ipAddress,
        enabled,
      });
    });

    invalidateEgressDispatcher(id);
    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not toggle Static IP.");
  }
}

/** Deletes a Static IP from the pool; linked accounts revert to unassigned (`ON DELETE SET NULL`). */
export async function deleteEgressIp(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  if (!id) return { ok: false, error: "Missing Static IP id." };

  try {
    await db().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(egressIps)
        .where(eq(egressIps.id, id))
        .limit(1);
      if (!existing) throw new ActionDomainError("Static IP not found.");

      await tx.delete(egressIps).where(eq(egressIps.id, id));

      await writeAudit(tx, session, "egress_ip.delete", "egress_ip", id, {
        label: existing.label,
        ipAddress: existing.ipAddress,
        region: existing.region,
      });
    });

    invalidateEgressDispatcher(id);
    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not delete Static IP.");
  }
}

/** Measures connectivity and latency through a Static IP and persists health metadata. */
export async function probeEgressIp(formData: FormData): Promise<ProviderActionResult> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  if (!id) return { ok: false, error: "Missing Static IP id." };

  try {
    const client = db();
    const [ipRow] = await client
      .select()
      .from(egressIps)
      .where(eq(egressIps.id, id))
      .limit(1);
    if (!ipRow) return { ok: false, error: "Static IP not found." };

    const result = await probeEgressIpConnectivity({
      id: ipRow.id,
      mode: ipRow.mode,
      ipAddress: ipRow.ipAddress,
      proxyUrl: ipRow.proxyUrlSealed,
    });
    const checkedAt = new Date().toISOString();

    await client.transaction(async (tx) => {
      await tx
        .update(egressIps)
        .set({
          healthStatus: result.healthStatus,
          lastLatencyMs: result.latencyMs,
          lastCheckedAt: checkedAt,
        })
        .where(eq(egressIps.id, id));

      await writeAudit(tx, session, "egress_ip.probe", "egress_ip", id, {
        label: ipRow.label,
        ipAddress: ipRow.ipAddress,
        ok: result.ok,
        healthStatus: result.healthStatus,
        latencyMs: result.latencyMs,
        ...(result.error ? { error: result.error } : {}),
      });
    });

    revalidateProviderViews();
    return { ok: true };
  } catch (error) {
    return asActionError(error, "Could not probe Static IP.");
  }
}
