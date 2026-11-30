"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth-guard";
import { getDb, invalidateConsoleCache } from "@/lib/db/queries";
import { auditLogs, publisherNodes } from "@/lib/db/schema";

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

export async function setNodeActive(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  const nodeId = String(formData.get("nodeId") ?? "").trim();
  const active = String(formData.get("active") ?? "").trim();
  if (!nodeId || (active !== "true" && active !== "false")) {
    throw new Error("Invalid node routing update");
  }

  const nextActive = active === "true";

  await db().transaction(async (tx) => {
    const [updated] = await tx
      .update(publisherNodes)
      .set({ active: nextActive })
      .where(eq(publisherNodes.id, nodeId))
      .returning({ id: publisherNodes.id, alias: publisherNodes.alias });

    if (!updated) {
      throw new Error("Publisher node not found.");
    }

    await tx.insert(auditLogs).values({
      id: `aud_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "publisher.node.toggle",
      targetType: "publisher_node",
      targetId: nodeId,
      detail: {
        alias: updated.alias,
        active: nextActive,
      },
    });
  });

  invalidateConsoleCache();
  safeRevalidate("/publisher");
  safeRevalidate("/admin");
}
