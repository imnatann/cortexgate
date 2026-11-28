import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/queries";
import { apiKeys } from "@/lib/db/schema";

export interface KeyRecord {
  id: string;
  name: string;
  allowedRoutes: string[];
  spendMicros: number;
  capMicros: number;
}

export function hashKey(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function newKeySecret(): string {
  return `sk-cg-${randomBytes(16).toString("hex")}`;
}

export function displayPrefix(secret: string): string {
  return `${secret.slice(0, 10)}...${secret.slice(-4)}`;
}

/** The demo secret for a seeded key, matching lib/db/seed.ts. */
export function demoSecret(keyId: string): string {
  return `sk-cg-demo-${keyId.replace(/_/g, "-")}`;
}

export async function verifyKey(secret: string): Promise<KeyRecord | null> {
  const db = getDb();
  if (!db) return null;
  const [row] = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      allowedRoutes: apiKeys.allowedRoutes,
      spendMicros: apiKeys.spendMicros,
      capMicros: apiKeys.capMicros,
    })
    .from(apiKeys)
    .where(eq(apiKeys.keyHash, hashKey(secret)))
    .limit(1);
  return row ?? null;
}
