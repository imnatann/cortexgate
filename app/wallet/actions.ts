"use server";

import { desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { invalidateConsoleCache } from "@/lib/db/queries";
import { requireSession } from "@/lib/auth-guard";
import { getStagingMaxDepositUsd, isStaging } from "@/lib/env";
import { getDb } from "@/lib/db/queries";
import { ledgerEntries } from "@/lib/db/schema";
import { pgError } from "@/lib/db/errors";

const MICROS = 1_000_000;
const RAILS = [
  "USDC",
  "USDC SOL",
  "USDC BASE",
  "USDC ARB",
  "CRYPTO",
  "CRYPTO ETH",
  "CRYPTO SOL",
  "CRYPTO BTC",
  "CRYPTO USDT",
  "QRIS",
];

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

function hex(length: number): string {
  let out = "";
  while (out.length < length) out += crypto.randomUUID().replace(/-/g, "");
  return out.slice(0, length);
}

function stampNow(): string {
  // shortcut: date is minute-resolution, so two deposits in the same minute tie on the
  // head read; upgrade to a sequence column if deposits ever need sub-minute ordering.
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

function safeRevalidate(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    /* ignore outside Next.js runtime */
  }
}

export type DepositActionResult =
  | { ok: true; status: "credited" }
  | { ok: false; error: string };

export async function recordDeposit(formData: FormData): Promise<DepositActionResult> {
  const session = await requireSession();
  const amount = Number(formData.get("amount"));
  const rail = String(formData.get("rail") ?? "").trim();
  const rawKey = String(formData.get("idempotencyKey") ?? "").trim();
  const idempotencyKey = rawKey.length > 0 && rawKey.length <= 128 ? rawKey : null;
  const staging = isStaging();
  const maxDepositUsd = getStagingMaxDepositUsd();
  if (!Number.isFinite(amount) || amount < 1 || amount > maxDepositUsd) {
    return {
      ok: false,
      error: staging
        ? `Staging sandbox deposits are capped between $1 and $${maxDepositUsd.toLocaleString("en-US")}.`
        : `Enter a deposit between $1 and $${maxDepositUsd.toLocaleString("en-US")}.`,
    };
  }
  if (!RAILS.includes(rail)) {
    return { ok: false, error: "Unsupported deposit rail." };
  }

  const amountMicros = Math.round(amount * MICROS);

  let alreadyCredited = false;
  try {
    await db().transaction(async (tx) => {
      if (idempotencyKey) {
        const [existing] = await tx
          .select({ id: ledgerEntries.id })
          .from(ledgerEntries)
          .where(eq(ledgerEntries.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existing) {
          alreadyCredited = true;
          return;
        }
      }

      // Serialize deposits per user so concurrent top-ups for one tenant cannot read the same head balance.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ledger:${session.userId}`}))`);
      const [head] = await tx
        .select({ balanceAfterMicros: ledgerEntries.balanceAfterMicros })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.userId, session.userId))
        .orderBy(desc(ledgerEntries.recordedAt), desc(ledgerEntries.id))
        .limit(1);

      await tx.insert(ledgerEntries).values({
        id: `led_${hex(12)}`,
        userId: session.userId,
        date: stampNow(),
        type: "DEPOSIT",
        rail,
        reference: `${staging ? "stg_dep" : "dep"}_${hex(8)}`,
        txHash: `${staging ? "0xstg" : "0x"}${hex(staging ? 45 : 48)}`,
        tokens: 0,
        amountMicros,
        balanceAfterMicros: (head?.balanceAfterMicros ?? 0) + amountMicros,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      });
    });
  } catch (error) {
    const pg = pgError(error);
    if (pg.code === "23505" && pg.constraint === "ledger_entries_idempotency_idx") {
      alreadyCredited = true;
    } else {
      throw error;
    }
  }

  if (!alreadyCredited) {
    invalidateConsoleCache();
    safeRevalidate("/wallet");
    safeRevalidate("/admin");
  }
  return { ok: true, status: "credited" };
}
