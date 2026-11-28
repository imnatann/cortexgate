"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth-guard";
import { getDb } from "@/lib/db/queries";
import { publisherNodes } from "@/lib/db/schema";

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

export async function setNodeActive(formData: FormData): Promise<void> {
  await requireSession();
  const nodeId = String(formData.get("nodeId") ?? "").trim();
  const active = String(formData.get("active") ?? "").trim();
  if (!nodeId || (active !== "true" && active !== "false")) {
    throw new Error("Invalid node routing update");
  }

  await db()
    .update(publisherNodes)
    .set({ active: active === "true" })
    .where(eq(publisherNodes.id, nodeId));

  revalidatePath("/publisher");
}
