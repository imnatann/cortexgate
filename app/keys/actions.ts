"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { invalidateConsoleCache } from "@/lib/db/queries";
import { requireSession } from "@/lib/auth-guard";
import { displayPrefix, hashKey, newKeySecret } from "@/lib/db/keys";
import { getDb } from "@/lib/db/queries";
import { apiKeys } from "@/lib/db/schema";

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

function safeRevalidate(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    /* ignore outside Next.js runtime */
  }
}

export async function createKey(_previous: string | null, formData: FormData): Promise<string> {
  const session = await requireSession();
  const name = String(formData.get("name") ?? "").trim();
  const routes = formData
    .getAll("allowedRoutes")
    .filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
  const cap = Number(formData.get("cap"));
  const secret = newKeySecret();

  await db()
    .insert(apiKeys)
    .values({
      id: `key_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      userId: session.userId,
      name: name || "Untitled key",
      prefix: displayPrefix(secret),
      keyHash: hashKey(secret),
      allowedRoutes: routes.length ? routes : ["All models"],
      spendMicros: 0,
      capMicros: Math.round((Number.isFinite(cap) && cap > 0 ? cap : 0) * 1_000_000),
      lastUsed: "never",
      zeroRetention: true,
      createdAt: new Date().toISOString().slice(0, 10),
    });

  invalidateConsoleCache();
  safeRevalidate("/keys");
  safeRevalidate("/admin");
  return secret;
}

export async function revokeKey(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "").trim();
  if (id) {
    const scope =
      session.role === "admin"
        ? eq(apiKeys.id, id)
        : and(eq(apiKeys.id, id), eq(apiKeys.userId, session.userId));
    await db().delete(apiKeys).where(scope);
  }
  invalidateConsoleCache();
  safeRevalidate("/keys");
  safeRevalidate("/admin");
}
