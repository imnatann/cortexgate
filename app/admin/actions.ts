"use server";

import { and, desc, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth-guard";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import type { ConsoleUserStatus, UserRole } from "@/lib/data";
import { getDb, invalidateConsoleCache } from "@/lib/db/queries";
import { getRuntimeEnv, getStagingMaxAdminAdjustUsd, isStaging } from "@/lib/env";
import { announcements, auditLogs, backgroundJobs, consoleUsers, ledgerEntries } from "@/lib/db/schema";
import { validateAnnouncement } from "@/lib/announcements";
import { drainGatewayJobs } from "@/lib/providers/workers";

const MICROS = 1_000_000;

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function hex(length: number): string {
  let out = "";
  while (out.length < length) out += crypto.randomUUID().replace(/-/g, "");
  return out.slice(0, length);
}

function stampNow(): string {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

function safeRevalidate(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    /* ignore outside Next.js runtime */
  }
}

export async function updateUserRole(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();

  const userId = field(formData, "userId");
  const role = field(formData, "role") as UserRole;

  if (!userId) {
    return { ok: false, error: "User ID is required." };
  }
  if (role !== "admin" && role !== "user") {
    return { ok: false, error: "Role must be admin or user." };
  }
  if (userId === session.userId && role !== "admin") {
    return { ok: false, error: "You cannot demote your own admin role." };
  }

  let errorMessage: string | null = null;

  await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('console_users_admin_guard'))`);

    const [target] = await tx
      .select({
        id: consoleUsers.id,
        email: consoleUsers.email,
        role: consoleUsers.role,
        status: consoleUsers.status,
      })
      .from(consoleUsers)
      .where(eq(consoleUsers.id, userId))
      .limit(1);

    if (!target) {
      errorMessage = "User not found.";
      return;
    }

    if (target.role === "admin" && role === "user") {
      const remainingAdmins = await tx
        .select({ id: consoleUsers.id })
        .from(consoleUsers)
        .where(
          and(
            eq(consoleUsers.role, "admin"),
            eq(consoleUsers.status, "active"),
            ne(consoleUsers.id, userId),
          ),
        );
      if (remainingAdmins.length === 0) {
        errorMessage = "Cannot demote the last active admin.";
        return;
      }
    }

    await tx.update(consoleUsers).set({ role }).where(eq(consoleUsers.id, userId));

    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "user.role.update",
      targetType: "console_user",
      targetId: userId,
      detail: {
        email: target.email,
        previousRole: target.role,
        role,
      },
    });
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  invalidateConsoleCache();
  safeRevalidate("/admin");
  return { ok: true };
}

export async function setUserStatus(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();

  const userId = field(formData, "userId");
  const status = field(formData, "status") as ConsoleUserStatus;

  if (!userId) {
    return { ok: false, error: "User ID is required." };
  }
  if (status !== "active" && status !== "suspended") {
    return { ok: false, error: "Status must be active or suspended." };
  }
  if (userId === session.userId && status === "suspended") {
    return { ok: false, error: "You cannot suspend your own account." };
  }

  let errorMessage: string | null = null;

  await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('console_users_admin_guard'))`);

    const [target] = await tx
      .select({
        id: consoleUsers.id,
        email: consoleUsers.email,
        role: consoleUsers.role,
        status: consoleUsers.status,
      })
      .from(consoleUsers)
      .where(eq(consoleUsers.id, userId))
      .limit(1);

    if (!target) {
      errorMessage = "User not found.";
      return;
    }

    if (target.role === "admin" && status === "suspended") {
      const remainingAdmins = await tx
        .select({ id: consoleUsers.id })
        .from(consoleUsers)
        .where(
          and(
            eq(consoleUsers.role, "admin"),
            eq(consoleUsers.status, "active"),
            ne(consoleUsers.id, userId),
          ),
        );
      if (remainingAdmins.length === 0) {
        errorMessage = "Cannot suspend the last active admin.";
        return;
      }
    }

    await tx.update(consoleUsers).set({ status }).where(eq(consoleUsers.id, userId));

    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: status === "suspended" ? "user.suspend" : "user.activate",
      targetType: "console_user",
      targetId: userId,
      detail: {
        email: target.email,
        previousStatus: target.status,
        status,
      },
    });
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  invalidateConsoleCache();
  safeRevalidate("/admin");
  return { ok: true };
}

export async function adjustUserCredits(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();

  const userId = field(formData, "userId");
  const rawAmount = Number(formData.get("amount"));
  const note = field(formData, "note").slice(0, 200) || "Admin credit adjustment";

  const maxAdjustUsd = getStagingMaxAdminAdjustUsd();
  const staging = isStaging();
  const env = getRuntimeEnv();

  if (!userId) {
    return { ok: false, error: "User ID is required." };
  }
  if (
    !Number.isFinite(rawAmount) ||
    rawAmount === 0 ||
    rawAmount < -maxAdjustUsd ||
    rawAmount > maxAdjustUsd
  ) {
    return {
      ok: false,
      error: staging
        ? `Staging credit adjustments are bounded between -$${maxAdjustUsd.toLocaleString("en-US")} and $${maxAdjustUsd.toLocaleString("en-US")}.`
        : `Enter a non-zero adjustment between -$${maxAdjustUsd.toLocaleString("en-US")} and $${maxAdjustUsd.toLocaleString("en-US")}.`,
    };
  }

  const amountMicros = Math.round(rawAmount * MICROS);
  if (amountMicros === 0) {
    return { ok: false, error: "Adjustment amount is too small." };
  }

  let errorMessage: string | null = null;

  await db().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: consoleUsers.id, email: consoleUsers.email })
      .from(consoleUsers)
      .where(eq(consoleUsers.id, userId))
      .limit(1);

    if (!target) {
      errorMessage = "User not found.";
      return;
    }

    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ledger:${userId}`}))`);
    const [head] = await tx
      .select({ balanceAfterMicros: ledgerEntries.balanceAfterMicros })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.userId, userId))
      .orderBy(desc(ledgerEntries.recordedAt), desc(ledgerEntries.id))
      .limit(1);

    const currentBalance = head?.balanceAfterMicros ?? 0;
    const nextBalance = currentBalance + amountMicros;
    if (nextBalance < 0) {
      errorMessage = `Insufficient balance: user has $${(currentBalance / MICROS).toFixed(2)}, cannot debit $${(Math.abs(amountMicros) / MICROS).toFixed(2)}.`;
      return;
    }

    await tx.insert(ledgerEntries).values({
      id: `led_${hex(12)}`,
      userId,
      date: stampNow(),
      type: amountMicros > 0 ? "STARTER CREDIT" : "USAGE SETTLEMENT",
      rail: "ADMIN",
      reference: note.slice(0, 80),
      txHash: `${staging ? "stg_adm_" : "admin_"}${hex(12)}`,
      tokens: 0,
      amountMicros,
      balanceAfterMicros: nextBalance,
    });

    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "user.credits.adjust",
      targetType: "console_user",
      targetId: userId,
      detail: {
        email: target.email,
        environment: env,
        amountUsd: amountMicros / MICROS,
        balanceBeforeUsd: currentBalance / MICROS,
        balanceAfterUsd: nextBalance / MICROS,
        note,
      },
    });
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  invalidateConsoleCache();
  safeRevalidate("/admin");
  safeRevalidate("/wallet");
  return { ok: true };
}

export async function resetCircuitBreaker(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();
  const providerId = field(formData, "providerId");
  if (!providerId) {
    return { ok: false, error: "Provider ID is required." };
  }

  const previousState = upstreamBreakers.stateOf(providerId);
  upstreamBreakers.recordSuccess(providerId);

  await db().insert(auditLogs).values({
    id: `aud_${hex(12)}`,
    actorUserId: session.userId,
    actorEmail: session.email,
    actorRole: session.role,
    action: "circuit_breaker.reset",
    targetType: "provider",
    targetId: providerId,
    detail: { providerId, previousState, nextState: "closed" },
  });

  safeRevalidate("/admin");
  return { ok: true };
}

export async function retryDlqJob(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();
  const jobId = field(formData, "jobId");
  if (!jobId) {
    return { ok: false, error: "Job ID is required." };
  }

  let errorMessage: string | null = null;
  const now = new Date();

  await db().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: backgroundJobs.id,
        topic: backgroundJobs.topic,
        status: backgroundJobs.status,
        attempts: backgroundJobs.attempts,
      })
      .from(backgroundJobs)
      .where(eq(backgroundJobs.id, jobId))
      .limit(1);

    if (!existing) {
      errorMessage = "Background job not found.";
      return;
    }

    await tx
      .update(backgroundJobs)
      .set({
        status: "pending",
        attempts: 0,
        runAt: now,
        lastError: null,
      })
      .where(eq(backgroundJobs.id, jobId));

    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "dlq_job.retry",
      targetType: "background_job",
      targetId: jobId,
      detail: {
        topic: existing.topic,
        previousStatus: existing.status,
        previousAttempts: existing.attempts,
      },
    });
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  safeRevalidate("/admin");
  return { ok: true };
}

export async function drainOutboxNow(): Promise<{
  ok: boolean;
  summary?: string;
  error?: string;
}> {
  const session = await requireAdmin();
  const client = db();

  const result = await drainGatewayJobs(client);
  const summary = `Claimed ${result.claimed}: ${result.completed} completed, ${result.retried} retried, ${result.deadLettered} dead-lettered.`;

  await client.insert(auditLogs).values({
    id: `aud_${hex(12)}`,
    actorUserId: session.userId,
    actorEmail: session.email,
    actorRole: session.role,
    action: "outbox.drain",
    targetType: "background_jobs",
    targetId: "outbox",
    detail: { ...result },
  });

  invalidateConsoleCache();
  safeRevalidate("/admin");
  return { ok: true, summary };
}

/** The column types are timestamps; the validator hands back ISO strings. */
function announcementRow(value: {
  title: string;
  body: string;
  tone: "info" | "success" | "warn" | "danger";
  href: string | null;
  linkLabel: string | null;
  priority: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}) {
  return {
    title: value.title,
    body: value.body,
    tone: value.tone,
    href: value.href,
    linkLabel: value.linkLabel,
    priority: value.priority,
    active: value.active,
    startsAt: value.startsAt ? new Date(value.startsAt) : null,
    endsAt: value.endsAt ? new Date(value.endsAt) : null,
  };
}

/** Announcements are the only admin content that reaches anonymous visitors, so they are audited. */
function announcementAuditDetail(value: {
  title: string;
  tone: string;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}): Record<string, unknown> {
  return {
    title: value.title,
    tone: value.tone,
    active: value.active,
    startsAt: value.startsAt,
    endsAt: value.endsAt,
  };
}

function announcementForm(formData: FormData) {
  return {
    title: field(formData, "title"),
    body: field(formData, "body"),
    tone: field(formData, "tone"),
    href: field(formData, "href"),
    linkLabel: field(formData, "linkLabel"),
    priority: field(formData, "priority") || "0",
    active: formData.get("active") === "on" || formData.get("active") === "true",
    startsAt: field(formData, "startsAt"),
    endsAt: field(formData, "endsAt"),
  };
}

/** Creates a new announcement, or replaces the one identified by `id` when present. */
export async function saveAnnouncement(
  formData: FormData,
): Promise<{ ok: boolean; error?: string; announcementId?: string }> {
  const session = await requireAdmin();

  const id = field(formData, "id");
  const parsed = validateAnnouncement(announcementForm(formData));
  if (!parsed.ok) {
    return { ok: false, error: parsed.errors[0] ?? "Invalid announcement." };
  }
  const value = parsed.value;

  try {
    if (id) {
      const [existing] = await db()
        .select({ id: announcements.id, title: announcements.title, active: announcements.active })
        .from(announcements)
        .where(eq(announcements.id, id))
        .limit(1);
      if (!existing) return { ok: false, error: "Announcement not found." };

      await db().transaction(async (tx) => {
        await tx
          .update(announcements)
          .set({ ...announcementRow(value), updatedAt: new Date() })
          .where(eq(announcements.id, id));
        await tx.insert(auditLogs).values({
          id: `aud_${hex(12)}`,
          actorUserId: session.userId,
          actorEmail: session.email,
          actorRole: session.role,
          action: "announcement.update",
          targetType: "announcement",
          targetId: id,
          detail: {
            previous: { title: existing.title, active: existing.active },
            ...announcementAuditDetail(value),
          },
        });
      });
      safeRevalidate("/admin");
      return { ok: true, announcementId: id };
    }

    const newId = `ann_${hex(12)}`;
    await db().transaction(async (tx) => {
      await tx.insert(announcements).values({ id: newId, ...announcementRow(value) });
      await tx.insert(auditLogs).values({
        id: `aud_${hex(12)}`,
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: "announcement.create",
        targetType: "announcement",
        targetId: newId,
        detail: announcementAuditDetail(value),
      });
    });
    safeRevalidate("/admin");
    return { ok: true, announcementId: newId };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not save the announcement." };
  }
}

export async function setAnnouncementActive(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  const active = field(formData, "active") === "true";
  if (!id) return { ok: false, error: "Announcement ID is required." };

  const [existing] = await db()
    .select({ id: announcements.id, title: announcements.title, active: announcements.active })
    .from(announcements)
    .where(eq(announcements.id, id))
    .limit(1);
  if (!existing) return { ok: false, error: "Announcement not found." };

  await db().transaction(async (tx) => {
    await tx
      .update(announcements)
      .set({ active, updatedAt: new Date() })
      .where(eq(announcements.id, id));
    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: active ? "announcement.publish" : "announcement.unpublish",
      targetType: "announcement",
      targetId: id,
      detail: { title: existing.title, previousActive: existing.active, active },
    });
  });

  safeRevalidate("/admin");
  return { ok: true };
}

export async function deleteAnnouncement(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();
  const id = field(formData, "id");
  if (!id) return { ok: false, error: "Announcement ID is required." };

  const [existing] = await db()
    .select({ id: announcements.id, title: announcements.title })
    .from(announcements)
    .where(eq(announcements.id, id))
    .limit(1);
  if (!existing) return { ok: false, error: "Announcement not found." };

  await db().transaction(async (tx) => {
    await tx.delete(announcements).where(eq(announcements.id, id));
    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "announcement.delete",
      targetType: "announcement",
      targetId: id,
      detail: { title: existing.title },
    });
  });

  safeRevalidate("/admin");
  return { ok: true };
}
