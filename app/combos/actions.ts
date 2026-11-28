"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { CachePolicy, ComboStep } from "@/lib/data";
import { policyFromForm } from "@/lib/combos/policy";
import { requireSession } from "@/lib/auth-guard";
import { getDb } from "@/lib/db/queries";
import { comboSteps, combos, models } from "@/lib/db/schema";

const SLUG_PATTERN = /^combo\/[a-z0-9-]+$/;
const MAX_STEPS = 6;

/** Validation failures inside the transaction; the message is the form's error string. */
class ComboError extends Error {}

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

/** Position-weighted traffic share: primary carries most, each fallback half the previous one. */
function stepShare(position: number, total: number): number {
  return Math.pow(2, total - 1 - position) / (Math.pow(2, total) - 1);
}

export async function saveCombo(_previous: string | null, formData: FormData): Promise<string> {
  await requireSession();
  const comboId = String(formData.get("comboId") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim() || "Untitled combo";
  const status = String(formData.get("status") ?? "");
  const description = String(formData.get("description") ?? "").trim();

  const modelIds = formData.getAll("stepModelId").map(String);
  const roles = formData.getAll("stepRole").map(String);
  const triggers = formData.getAll("stepTrigger").map(String);
  const caches = formData.getAll("stepCache").map(String);
  const rates = formData.getAll("stepRate").map(Number);

  if (!SLUG_PATTERN.test(slug)) return "Alias must look like combo/lowercase-name.";
  if (modelIds.length === 0) return "Add at least one model to the chain.";
  if (modelIds.length > MAX_STEPS) return `A chain can hold at most ${MAX_STEPS} steps.`;
  if (modelIds.some((modelId) => !modelId)) return "Every step needs a model.";
  if (status !== "active" && status !== "paused") return "Status must be active or paused.";
  if (rates.length !== modelIds.length || rates.some((rate) => !Number.isFinite(rate) || rate < 0))
    return "Every step needs a rate of zero or more.";

  const policy = policyFromForm(formData);
  if ("error" in policy) return policy.error;

  const id = comboId || `cbo_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const stepRows = modelIds.map((modelId, position) => ({
    comboId: id,
    position,
    modelId,
    role: roles[position] as ComboStep["role"],
    trigger: triggers[position] ?? "",
    cache: (caches[position] ?? "None") as CachePolicy,
    rateMicros: Math.round(rates[position] * 1_000_000),
    share: stepShare(position, modelIds.length),
  }));

  try {
    await db().transaction(async (tx) => {
      // The gateway resolves an alias by slug alone, so two rows must never share one.
      const [taken] = await tx
        .select({ id: combos.id })
        .from(combos)
        .where(and(eq(combos.slug, slug), ne(combos.id, id)))
        .limit(1);
      if (taken) throw new ComboError("That alias already belongs to another combo.");

      // combo_steps has no FK, so a stale submit could name a model the catalog no longer has.
      const catalog = new Set(
        (await tx.select({ id: models.id }).from(models)).map((row) => row.id),
      );
      const unknown = modelIds.find((modelId) => !catalog.has(modelId));
      if (unknown) throw new ComboError(`Unknown model in chain: ${unknown}.`);

      // A draft combo from the studio has an id but no row yet; insert it rather than update nothing.
      const updated = comboId
        ? await tx
            .update(combos)
            .set({ slug, name, status, description, ...policy })
            .where(eq(combos.id, comboId))
            .returning({ id: combos.id })
        : [];
      if (updated.length === 0) {
        await tx.insert(combos).values({
          id,
          slug,
          name,
          status,
          description,
          volumePerWeek: 0,
          cacheHitPct: 0,
          // Derived display figures, never inputs: the studio blends rates from the chain.
          avgDiscountPct: 0,
          activeRequests: 0,
          avgTtftMs: 0,
          ...policy,
        });
      }
      await tx.delete(comboSteps).where(eq(comboSteps.comboId, id));
      await tx.insert(comboSteps).values(stepRows);
    });
  } catch (error) {
    if (error instanceof ComboError) return error.message;
    // Concurrent saves can both pass the check above; the slug index is the backstop.
    const pg = error as { code?: string; constraint?: string };
    if (pg.code === "23505" && pg.constraint === "combos_slug_idx")
      return "That alias already belongs to another combo.";
    throw error;
  }

  revalidatePath("/combos");
  return "saved";
}

export async function deleteCombo(formData: FormData): Promise<void> {
  await requireSession();
  const id = String(formData.get("id") ?? "");
  if (id) await db().delete(combos).where(eq(combos.id, id));
  revalidatePath("/combos");
}
