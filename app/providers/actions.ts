"use server";

import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth-guard";
import { open, seal } from "@/lib/crypto";
import { getDb } from "@/lib/db/queries";
import { pollDeviceFlow, startDeviceFlow } from "@/lib/providers/oauth";
import { getProvider } from "@/lib/providers/registry";
import {
  gatewayAccounts,
  gatewayProviderModels,
  gatewayProviders,
} from "@/lib/db/schema";

function db() {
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
  const value = Number(field(formData, name));
  return Number.isFinite(value) && value > 0 ? value : null;
}

// Trust boundary: an unauthenticated console must not aim an upstream at an internal address.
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

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function accountRow(providerId: string, label: string, credential: string) {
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
  };
}

export async function addAccount(formData: FormData): Promise<void> {
  await requireSession();
  const providerId = field(formData, "providerId");
  const label = field(formData, "label");
  const credential = field(formData, "credential");

  if (label && credential) {
    await db()
      .insert(gatewayAccounts)
      .values(accountRow(providerId, label, seal(credential)));
  }

  revalidatePath("/providers");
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

export async function bulkAddAccounts(formData: FormData): Promise<void> {
  await requireSession();
  const providerId = field(formData, "providerId");
  const payload = field(formData, "payload");

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    throw new Error(
      `Could not parse bulk import payload as JSON. Expected ${BULK_SHAPES}.`,
    );
  }

  const credentials = bulkEntries(parsed)
    .map(credentialOf)
    .filter((credential) => credential.length > 0 && credential.length <= 512)
    .slice(0, 50);

  if (credentials.length > 0) {
    const client = db();
    const stored = await client
      .select({ credential: gatewayAccounts.credential })
      .from(gatewayAccounts)
      .where(eq(gatewayAccounts.providerId, providerId));
    const seen = new Set(stored.map((row) => open(row.credential)));

    const rows = [];
    for (const credential of credentials) {
      if (seen.has(credential)) continue;
      seen.add(credential);
      rows.push(
        accountRow(providerId, `Bulk import ${rows.length + 1}`, seal(credential)),
      );
    }

    if (rows.length > 0) await client.insert(gatewayAccounts).values(rows);
  }

  revalidatePath("/providers");
}

export async function setAccountStatus(formData: FormData): Promise<void> {
  await requireSession();
  const id = field(formData, "id");
  const status = field(formData, "status");

  if (id && (status === "enabled" || status === "disabled")) {
    await db()
      .update(gatewayAccounts)
      .set({ status })
      .where(eq(gatewayAccounts.id, id));
  }

  revalidatePath("/providers");
}

export async function deleteAccount(formData: FormData): Promise<void> {
  await requireSession();
  const id = field(formData, "id");

  if (id) {
    await db().delete(gatewayAccounts).where(eq(gatewayAccounts.id, id));
  }

  revalidatePath("/providers");
}

export async function saveProviderSettings(formData: FormData): Promise<void> {
  await requireSession();
  const providerId = field(formData, "providerId");
  const baseUrl = validatedBaseUrl(field(formData, "baseUrl"));
  const askPct = optionalNumber(formData, "askPct");
  const maxConcurrent = optionalNumber(formData, "maxConcurrent");

  if (baseUrl === null) {
    revalidatePath("/providers");
    return;
  }

  if (providerId) {
    await db()
      .update(gatewayProviders)
      .set({
        baseUrl,
        enabled: formData.get("enabled") === "on",
        ...(askPct === null ? {} : { askPct: clamp(askPct, 50, 99.9) }),
        ...(maxConcurrent === null
          ? {}
          : { maxConcurrent: Math.round(clamp(maxConcurrent, 1, 64)) }),
        updatedAt: new Date(),
      })
      .where(eq(gatewayProviders.id, providerId));
  }

  revalidatePath("/providers");
}

export async function saveModelSettings(formData: FormData): Promise<void> {
  await requireSession();
  const providerId = field(formData, "providerId");
  const modelId = field(formData, "modelId");
  const askPct = optionalNumber(formData, "askPct");

  if (providerId && modelId) {
    await db()
      .update(gatewayProviderModels)
      .set({
        serving: formData.get("serving") === "on",
        ...(askPct === null ? {} : { askPct: clamp(askPct, 50, 99.9) }),
      })
      .where(
        and(
          eq(gatewayProviderModels.providerId, providerId),
          eq(gatewayProviderModels.modelId, modelId),
        ),
      );
  }

  revalidatePath("/providers");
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
  await requireSession();
  const providerId = field(formData, "providerId");
  const flow = await startDeviceFlow(await providerBaseUrl(providerId));
  return flow.authUrl;
}

export async function finishConnect(formData: FormData): Promise<string> {
  await requireSession();
  const providerId = field(formData, "providerId");
  const state = field(formData, "state");
  if (!providerId || !state) throw new Error("Missing providerId or state.");

  const result = await pollDeviceFlow(await providerBaseUrl(providerId), state);
  if (!result) return "waiting";

  // The state is the idempotency key: a second poll for the same sign-in reuses its account id.
  const id = `acct_${createHash("sha256")
    .update(`${providerId}:${state}`)
    .digest("hex")
    .slice(0, 12)}`;

  await db()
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
    })
    .onConflictDoNothing();

  revalidatePath("/providers");
  return "connected";
}
