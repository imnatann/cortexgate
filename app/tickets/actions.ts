"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireSession } from "@/lib/auth-guard";
import type { TicketCategory, TicketPriority, TicketStatus } from "@/lib/data";
import { getDb, invalidateConsoleCache } from "@/lib/db/queries";
import { auditLogs, consoleUsers, ticketMessages, tickets } from "@/lib/db/schema";
import { pgError } from "@/lib/db/errors";

const SLA_HOURS_BY_PRIORITY: Record<TicketPriority, number> = {
  urgent: 2,
  high: 8,
  normal: 24,
  low: 48,
};

const VALID_CATEGORIES = new Set<TicketCategory>([
  "billing",
  "routing",
  "api_key",
  "provider",
  "account",
  "other",
]);

const VALID_PRIORITIES = new Set<TicketPriority>(["low", "normal", "high", "urgent"]);

const VALID_STATUSES = new Set<TicketStatus>([
  "open",
  "in_progress",
  "waiting_user",
  "resolved",
  "closed",
]);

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

function safeRevalidate(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    /* ignore outside Next.js runtime */
  }
}

function normalizeOptionalRef(value: string, maxLen: number): string | null {
  if (!value || value === "none") return null;
  return value.slice(0, maxLen);
}

export async function createTicket(
  formData: FormData,
): Promise<{ ok: boolean; ticketId?: string; error?: string }> {
  const session = await requireSession();

  const subject = field(formData, "subject");
  const categoryRaw = field(formData, "category") as TicketCategory;
  const priorityRaw = field(formData, "priority") as TicketPriority;
  const body = field(formData, "body");
  const relatedTraceId = normalizeOptionalRef(field(formData, "relatedTraceId"), 128);
  const relatedProviderId = normalizeOptionalRef(field(formData, "relatedProviderId"), 64);

  if (subject.length < 3 || subject.length > 200) {
    return { ok: false, error: "Subject must be between 3 and 200 characters." };
  }
  if (!VALID_CATEGORIES.has(categoryRaw)) {
    return { ok: false, error: "Select a valid ticket category." };
  }
  if (!VALID_PRIORITIES.has(priorityRaw)) {
    return { ok: false, error: "Select a valid priority level." };
  }
  if (body.length < 3 || body.length > 8000) {
    return { ok: false, error: "Message body must be between 3 and 8,000 characters." };
  }

  const now = new Date();
  const slaDueAt = new Date(now.getTime() + SLA_HOURS_BY_PRIORITY[priorityRaw] * 3_600_000);
  const ticketId = `tkt_${hex(12)}`;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const ticketNumber = `TKT-${hex(6).toUpperCase()}`;
    try {
      await db().transaction(async (tx) => {
        await tx.insert(tickets).values({
          id: ticketId,
          ticketNumber,
          userId: session.userId,
          subject,
          category: categoryRaw,
          priority: priorityRaw,
          status: "open",
          assignedAdminId: null,
          relatedTraceId,
          relatedProviderId,
          slaDueAt,
          firstResponseAt: null,
          resolvedAt: null,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(ticketMessages).values({
          id: `tmsg_${hex(12)}`,
          ticketId,
          authorId: session.userId,
          authorRole: session.role,
          body,
          isInternal: false,
          createdAt: now,
        });
      });

      invalidateConsoleCache();
      safeRevalidate("/tickets");
      safeRevalidate("/admin");
      return { ok: true, ticketId };
    } catch (error) {
      const pg = pgError(error);
      if (pg.code === "23505" && pg.constraint === "tickets_ticket_number_idx" && attempt < 2) {
        continue;
      }
      throw error;
    }
  }

  return { ok: false, error: "Could not allocate a unique ticket number. Try again." };
}

export async function replyTicket(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireSession();

  const ticketId = field(formData, "ticketId") || field(formData, "id");
  const body = field(formData, "body");
  const internalFlag = field(formData, "isInternal").toLowerCase();
  const isInternal = internalFlag === "true" || internalFlag === "on" || internalFlag === "1";

  if (!ticketId) {
    return { ok: false, error: "Ticket ID is required." };
  }
  if (body.length < 1 || body.length > 8000) {
    return { ok: false, error: "Reply message must be between 1 and 8,000 characters." };
  }
  if (isInternal && session.role !== "admin") {
    return { ok: false, error: "Only admins can post internal staff notes." };
  }

  const now = new Date();
  let errorMessage: string | null = null;

  await db().transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    if (!ticket) {
      errorMessage = "Ticket not found.";
      return;
    }
    if (ticket.userId !== session.userId && session.role !== "admin") {
      errorMessage = "You do not have permission to reply to this ticket.";
      return;
    }

    await tx.insert(ticketMessages).values({
      id: `tmsg_${hex(12)}`,
      ticketId,
      authorId: session.userId,
      authorRole: session.role,
      body,
      isInternal,
      createdAt: now,
    });

    let nextStatus: TicketStatus = ticket.status;
    let firstResponseAt = ticket.firstResponseAt;

    if (session.role === "admin" && !isInternal) {
      if (!firstResponseAt) {
        firstResponseAt = now;
      }
      if (ticket.status === "open" || ticket.status === "in_progress") {
        nextStatus = "waiting_user";
      }
    } else if (session.role !== "admin") {
      if (ticket.status === "open" || ticket.status === "waiting_user") {
        nextStatus = "in_progress";
      }
    }

    await tx
      .update(tickets)
      .set({
        status: nextStatus,
        firstResponseAt,
        updatedAt: now,
      })
      .where(eq(tickets.id, ticketId));

    if (session.role === "admin") {
      await tx.insert(auditLogs).values({
        id: `aud_${hex(12)}`,
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: "ticket.reply",
        targetType: "ticket",
        targetId: ticketId,
        detail: {
          ticketNumber: ticket.ticketNumber,
          status: nextStatus,
          isInternal,
        },
        createdAt: now,
      });
    }
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  invalidateConsoleCache();
  safeRevalidate("/tickets");
  safeRevalidate("/admin");
  return { ok: true };
}

export async function updateTicketAdmin(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdmin();

  const ticketId = field(formData, "ticketId") || field(formData, "id");
  const statusRaw = field(formData, "status");
  const priorityRaw = field(formData, "priority");
  const hasAssigneeField = formData.has("assignedAdminId");
  const assignedAdminRaw = field(formData, "assignedAdminId");

  if (!ticketId) {
    return { ok: false, error: "Ticket ID is required." };
  }
  if (statusRaw && !VALID_STATUSES.has(statusRaw as TicketStatus)) {
    return { ok: false, error: "Invalid ticket status." };
  }
  if (priorityRaw && !VALID_PRIORITIES.has(priorityRaw as TicketPriority)) {
    return { ok: false, error: "Invalid ticket priority." };
  }

  const now = new Date();
  let errorMessage: string | null = null;

  await db().transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    if (!ticket) {
      errorMessage = "Ticket not found.";
      return;
    }

    let nextAssignedAdminId = ticket.assignedAdminId;
    if (hasAssigneeField) {
      if (!assignedAdminRaw) {
        nextAssignedAdminId = null;
      } else {
        const [assignee] = await tx
          .select({ id: consoleUsers.id, role: consoleUsers.role })
          .from(consoleUsers)
          .where(eq(consoleUsers.id, assignedAdminRaw))
          .limit(1);
        if (!assignee || assignee.role !== "admin") {
          errorMessage = "Assigned operator must be an admin account.";
          return;
        }
        nextAssignedAdminId = assignee.id;
      }
    }

    const nextStatus = (statusRaw || ticket.status) as TicketStatus;
    const nextPriority = (priorityRaw || ticket.priority) as TicketPriority;
    const nextSlaDueAt =
      nextPriority !== ticket.priority
        ? new Date(ticket.createdAt.getTime() + SLA_HOURS_BY_PRIORITY[nextPriority] * 3_600_000)
        : ticket.slaDueAt;

    let nextResolvedAt = ticket.resolvedAt;
    if (nextStatus === "resolved" || nextStatus === "closed") {
      nextResolvedAt = ticket.resolvedAt ?? now;
    } else if (statusRaw) {
      nextResolvedAt = null;
    }

    await tx
      .update(tickets)
      .set({
        status: nextStatus,
        priority: nextPriority,
        assignedAdminId: nextAssignedAdminId,
        slaDueAt: nextSlaDueAt,
        resolvedAt: nextResolvedAt,
        updatedAt: now,
      })
      .where(eq(tickets.id, ticketId));

    await tx.insert(auditLogs).values({
      id: `aud_${hex(12)}`,
      actorUserId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "ticket.update",
      targetType: "ticket",
      targetId: ticketId,
      detail: {
        ticketNumber: ticket.ticketNumber,
        previousStatus: ticket.status,
        status: nextStatus,
        previousPriority: ticket.priority,
        priority: nextPriority,
        assignedAdminId: nextAssignedAdminId,
      },
      createdAt: now,
    });
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  invalidateConsoleCache();
  safeRevalidate("/tickets");
  safeRevalidate("/admin");
  return { ok: true };
}

export async function closeOrReopenTicket(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireSession();

  const ticketId = field(formData, "ticketId") || field(formData, "id");
  const rawAction = (field(formData, "status") || field(formData, "action")).toLowerCase();

  const mappedStatus: TicketStatus | null =
    rawAction === "close" || rawAction === "closed"
      ? "closed"
      : rawAction === "resolve" || rawAction === "resolved"
        ? "resolved"
        : rawAction === "reopen" || rawAction === "open"
          ? "open"
          : null;

  if (!ticketId) {
    return { ok: false, error: "Ticket ID is required." };
  }
  if (!mappedStatus) {
    return { ok: false, error: "Status must be closed, resolved, or open." };
  }

  const now = new Date();
  let errorMessage: string | null = null;

  await db().transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    if (!ticket) {
      errorMessage = "Ticket not found.";
      return;
    }
    if (ticket.userId !== session.userId && session.role !== "admin") {
      errorMessage = "You do not have permission to update this ticket.";
      return;
    }

    const nextResolvedAt =
      mappedStatus === "closed" || mappedStatus === "resolved"
        ? (ticket.resolvedAt ?? now)
        : null;

    await tx
      .update(tickets)
      .set({
        status: mappedStatus,
        resolvedAt: nextResolvedAt,
        updatedAt: now,
      })
      .where(eq(tickets.id, ticketId));

    if (session.role === "admin") {
      await tx.insert(auditLogs).values({
        id: `aud_${hex(12)}`,
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: mappedStatus === "open" ? "ticket.reopen" : "ticket.close",
        targetType: "ticket",
        targetId: ticketId,
        detail: {
          ticketNumber: ticket.ticketNumber,
          previousStatus: ticket.status,
          status: mappedStatus,
        },
        createdAt: now,
      });
    }
  });

  if (errorMessage) {
    return { ok: false, error: errorMessage };
  }

  invalidateConsoleCache();
  safeRevalidate("/tickets");
  safeRevalidate("/admin");
  return { ok: true };
}
