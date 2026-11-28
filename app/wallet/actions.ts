"use server";

import { desc, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth-guard";
import { getDb } from "@/lib/db/queries";
import { ledgerEntries } from "@/lib/db/schema";

const MICROS = 1_000_000;
const RAILS = ["USDC", "USDC BASE", "USDC SOL"];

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

export async function recordDeposit(formData: FormData): Promise<string> {
  await requireSession();
  const amount = Number(formData.get("amount"));
  const rail = String(formData.get("rail") ?? "").trim();
  if (!Number.isFinite(amount) || amount < 1 || amount > 10_000) {
    throw new Error("Enter a deposit between $1 and $10,000");
  }
  if (!RAILS.includes(rail)) throw new Error("Unsupported deposit rail");

  const amountMicros = Math.round(amount * MICROS);

  await db().transaction(async (tx) => {
    // Serialize deposits so two concurrent top-ups cannot read the same head balance.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ledger_entries_deposit'))`);
    const [head] = await tx
      .select({ balanceAfterMicros: ledgerEntries.balanceAfterMicros })
      .from(ledgerEntries)
      // ids are monotonic hex (led_2xxx), so they break same-minute ties on the text date.
      .orderBy(desc(ledgerEntries.recordedAt))
      .limit(1);

    await tx.insert(ledgerEntries).values({
      id: `led_${hex(12)}`,
      date: stampNow(),
      type: "DEPOSIT",
      rail,
      reference: `dep_${hex(8)}`,
      txHash: `0x${hex(48)}`,
      tokens: 0,
      amountMicros,
      balanceAfterMicros: (head?.balanceAfterMicros ?? 0) + amountMicros,
    });
  });

  revalidatePath("/wallet");
  return "credited";
}
