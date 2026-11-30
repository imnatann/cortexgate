import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { getDb } from "@/lib/db/queries";
import { idempotencyRecords } from "@/lib/db/schema";

type Db = NonNullable<ReturnType<typeof getDb>>;

export function hashRequestPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export type IdempotencyLookup =
  | { kind: "miss" }
  | { kind: "conflict" }
  | {
      kind: "replay";
      statusCode: number;
      headers: Record<string, string>;
      body: string;
    };

export async function lookupIdempotentResponse(
  db: Db,
  key: string,
  route: string,
  requestHash: string,
): Promise<IdempotencyLookup> {
  const compositeKey = `${route}:${key}`;
  const [row] = await db
    .select()
    .from(idempotencyRecords)
    .where(and(eq(idempotencyRecords.key, compositeKey), gt(idempotencyRecords.expiresAt, new Date())))
    .limit(1);

  if (!row) return { kind: "miss" };
  if (row.requestHash !== requestHash) return { kind: "conflict" };
  return {
    kind: "replay",
    statusCode: row.statusCode,
    headers: row.headers,
    body: row.body,
  };
}

export async function storeIdempotentResponse(
  db: Db,
  input: {
    key: string;
    route: string;
    requestHash: string;
    statusCode: number;
    headers: Record<string, string>;
    body: string;
    ttlMs?: number;
  },
): Promise<void> {
  const expiresAt = new Date(Date.now() + Math.max(60_000, input.ttlMs ?? 86_400_000));
  await db
    .insert(idempotencyRecords)
    .values({
      key: `${input.route}:${input.key}`,
      route: input.route,
      requestHash: input.requestHash,
      statusCode: input.statusCode,
      headers: input.headers,
      body: input.body,
      expiresAt,
    })
    .onConflictDoNothing();
}
