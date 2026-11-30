"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  closeOrReopenTicket,
  createTicket,
  replyTicket,
  updateTicketAdmin,
} from "@/app/tickets/actions";
import styles from "@/app/tickets/tickets.module.css";
import InlineNotice from "@/components/ui/InlineNotice";
import Modal from "@/components/ui/Modal";
import SelectMenu, { type SelectOption } from "@/components/ui/SelectMenu";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import Tabs, { type TabItem } from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { SearchIcon } from "@/components/ui/icons";
import type {
  ConsoleUserRow,
  Provider,
  TicketCategory,
  TicketMessageRow,
  TicketPriority,
  TicketRow,
  TicketStatus,
  Trace,
  UserRole,
} from "@/lib/data";

export interface TicketsThreadPayload {
  ticket: TicketRow;
  messages: TicketMessageRow[];
}

interface TicketsManagerProps {
  currentUser: {
    userId: string;
    email: string;
    role: UserRole;
  };
  tickets: TicketRow[];
  selectedThread: TicketsThreadPayload | null;
  traces: Trace[];
  providers: Provider[];
  adminUsers: ConsoleUserRow[];
  serverNowIso: string;
  initialTraceId?: string;
  initialCreateOpen?: boolean;
}

type QueueStatusFilter = "all" | "open" | "in_progress" | "waiting_user" | "resolved";

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: "billing", label: "Billing & Credits", hint: "Deposits, balances, settlement" },
  { value: "routing", label: "Combos & Routing", hint: "Failover, latency, aliases" },
  { value: "api_key", label: "API Keys", hint: "Key limits, auth errors, scoping" },
  { value: "provider", label: "Upstream & Providers", hint: "429s, 5xx, static egress" },
  { value: "account", label: "Account & Access", hint: "Roles, invites, login" },
  { value: "other", label: "Other", hint: "General support inquiry" },
];

const PRIORITY_OPTIONS: SelectOption[] = [
  { value: "urgent", label: "Urgent", badge: "2h SLA" },
  { value: "high", label: "High", badge: "8h SLA" },
  { value: "normal", label: "Normal", badge: "24h SLA" },
  { value: "low", label: "Low", badge: "48h SLA" },
];

const TRIAGE_STATUS_OPTIONS: SelectOption[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "waiting_user", label: "Waiting User" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

const CATEGORY_LABEL: Record<TicketCategory, string> = {
  billing: "Billing & Credits",
  routing: "Combos & Routing",
  api_key: "API Keys",
  provider: "Upstream & Providers",
  account: "Account & Access",
  other: "Other",
};

const PRIORITY_LABEL: Record<TicketPriority, string> = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  low: "Low",
};

const PRIORITY_TONE: Record<TicketPriority, StatusTone> = {
  urgent: "danger",
  high: "warn",
  normal: "info",
  low: "neutral",
};

const STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  waiting_user: "Waiting User",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_TONE: Record<TicketStatus, StatusTone> = {
  open: "warn",
  in_progress: "info",
  waiting_user: "neutral",
  resolved: "success",
  closed: "neutral",
};

function formatStamp(iso: string | null | undefined): string {
  if (!iso) return "--";
  return iso.slice(0, 16).replace("T", " ");
}

function formatDuration(diffMs: number): string {
  const totalMinutes = Math.max(0, Math.floor(diffMs / 60_000));
  if (totalMinutes < 1) return "<1m";
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function computeSla(
  ticket: TicketRow,
  nowMs: number,
): { label: string; tone: StatusTone; atRisk: boolean } {
  const dueMs = Date.parse(ticket.slaDueAt);
  if (ticket.status === "resolved" || ticket.status === "closed") {
    const resolvedMs = ticket.resolvedAt ? Date.parse(ticket.resolvedAt) : NaN;
    if (Number.isFinite(dueMs) && Number.isFinite(resolvedMs) && resolvedMs > dueMs) {
      return { label: "SLA Late", tone: "warn", atRisk: false };
    }
    return { label: "SLA Met", tone: "success", atRisk: false };
  }

  if (!Number.isFinite(dueMs)) {
    return { label: "SLA Active", tone: "neutral", atRisk: false };
  }

  const remainingMs = dueMs - nowMs;
  if (remainingMs <= 0) {
    return { label: `SLA Breached (${formatDuration(-remainingMs)})`, tone: "danger", atRisk: true };
  }
  if (remainingMs <= 2 * 3_600_000) {
    return { label: `SLA ${formatDuration(remainingMs)} left`, tone: "warn", atRisk: true };
  }
  return { label: `SLA ${formatDuration(remainingMs)} left`, tone: "neutral", atRisk: false };
}

function matchesStatusFilter(status: TicketStatus, filter: QueueStatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "resolved") return status === "resolved" || status === "closed";
  return status === filter;
}

export default function TicketsManager({
  currentUser,
  tickets,
  selectedThread,
  traces,
  providers,
  adminUsers,
  serverNowIso,
  initialTraceId,
  initialCreateOpen = false,
}: TicketsManagerProps) {
  const router = useRouter();
  const isAdmin = currentUser.role === "admin";
  const [nowMs, setNowMs] = useState(() => Date.parse(serverNowIso) || Date.now());
  const [navPending, startNavTransition] = useTransition();
  const [optimisticSelectedId, setOptimisticSelectedId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Create ticket modal state
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [newSubject, setNewSubject] = useState("");
  const [newCategory, setNewCategory] = useState<TicketCategory>(
    initialTraceId ? "routing" : "billing",
  );
  const [newPriority, setNewPriority] = useState<TicketPriority>("normal");
  const [newTraceId, setNewTraceId] = useState(initialTraceId || "none");
  const [newProviderId, setNewProviderId] = useState("none");
  const [newBody, setNewBody] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createPending, startCreateTransition] = useTransition();

  // Thread reply / triage / lifecycle state
  const activeTicket = selectedThread?.ticket ?? null;
  const activeMessages = selectedThread?.messages ?? [];
  const [replyBody, setReplyBody] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [replyPending, startReplyTransition] = useTransition();

  const [triageStatus, setTriageStatus] = useState<TicketStatus>(activeTicket?.status ?? "open");
  const [triagePriority, setTriagePriority] = useState<TicketPriority>(
    activeTicket?.priority ?? "normal",
  );
  const [triageAssigneeId, setTriageAssigneeId] = useState<string>(
    activeTicket?.assignedAdminId ?? "",
  );
  const [triagePending, startTriageTransition] = useTransition();
  const [lifecyclePending, startLifecycleTransition] = useTransition();

  const [detailNotice, setDetailNotice] = useState<{
    tone: "info" | "success" | "warn";
    title: string;
    body: string;
  } | null>(null);

  // Keep countdown timers fresh every minute after hydration without causing initial hydration drift.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync triage dropdowns and clear optimistic pending ID whenever the server delivers the active thread.
  useEffect(() => {
    setOptimisticSelectedId(null);
    if (!activeTicket) return;
    setTriageStatus(activeTicket.status);
    setTriagePriority(activeTicket.priority);
    setTriageAssigneeId(activeTicket.assignedAdminId ?? "");
    setReplyBody("");
    setIsInternalNote(false);
  }, [
    activeTicket?.id,
    activeTicket?.status,
    activeTicket?.priority,
    activeTicket?.assignedAdminId,
  ]);

  const providerNameMap = useMemo(
    () => Object.fromEntries(providers.map((p) => [p.id, p.name])),
    [providers],
  );

  const traceOptions: SelectOption[] = useMemo(() => {
    const base: SelectOption[] = [{ value: "none", label: "None (general issue)" }];
    const seen = new Set<string>();
    const recentTraces = traces.slice(0, 40);
    for (const trace of recentTraces) {
      seen.add(trace.id);
      base.push({
        value: trace.id,
        label: trace.id,
        hint: trace.modelId,
        badge: trace.status,
      });
    }
    if (initialTraceId && initialTraceId !== "none" && !seen.has(initialTraceId)) {
      base.splice(1, 0, {
        value: initialTraceId,
        label: initialTraceId,
        hint: "Preselected from trace logs",
      });
    }
    return base;
  }, [traces, initialTraceId]);

  const providerOptions: SelectOption[] = useMemo(() => {
    const base: SelectOption[] = [{ value: "none", label: "None" }];
    for (const provider of providers) {
      base.push({
        value: provider.id,
        label: provider.name,
        hint: provider.id,
        badge: provider.status,
      });
    }
    return base;
  }, [providers]);

  const assigneeOptions: SelectOption[] = useMemo(() => {
    const base: SelectOption[] = [{ value: "", label: "Unassigned" }];
    for (const admin of adminUsers) {
      base.push({
        value: admin.id,
        label: admin.name ? `${admin.name} (${admin.email})` : admin.email,
        hint: admin.email,
      });
    }
    return base;
  }, [adminUsers]);

  const metrics = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let waitingUser = 0;
    let slaAtRisk = 0;
    let resolved = 0;

    for (const ticket of tickets) {
      if (ticket.status === "open") open += 1;
      else if (ticket.status === "in_progress") inProgress += 1;
      else if (ticket.status === "waiting_user") waitingUser += 1;
      else if (ticket.status === "resolved" || ticket.status === "closed") resolved += 1;

      if (computeSla(ticket, nowMs).atRisk) {
        slaAtRisk += 1;
      }
    }

    return { open, inProgress, waitingUser, slaAtRisk, resolved };
  }, [tickets, nowMs]);

  const queueTabs: TabItem[] = useMemo(
    () => [
      { id: "all", label: "All" },
      { id: "open", label: "Open" },
      { id: "in_progress", label: "In Progress" },
      { id: "waiting_user", label: "Waiting User" },
      { id: "resolved", label: "Resolved" },
    ],
    [],
  );

  const filteredTickets = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (!matchesStatusFilter(ticket.status, statusFilter)) return false;
      if (!needle) return true;
      return (
        ticket.ticketNumber.toLowerCase().includes(needle) ||
        ticket.subject.toLowerCase().includes(needle) ||
        (ticket.userEmail ?? "").toLowerCase().includes(needle) ||
        (ticket.relatedTraceId ?? "").toLowerCase().includes(needle) ||
        CATEGORY_LABEL[ticket.category].toLowerCase().includes(needle)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  const highlightedId = optimisticSelectedId ?? activeTicket?.id ?? "";

  const openCreateModal = useCallback(() => {
    setCreateError(null);
    setCreateOpen(true);
  }, []);

  const closeCreateModal = useCallback(() => {
    setCreateOpen(false);
    setCreateError(null);
  }, []);

  function handleSelectTicket(ticketId: string) {
    if (ticketId === highlightedId) return;
    setDetailNotice(null);
    setOptimisticSelectedId(ticketId);
    startNavTransition(() => {
      router.push(`/tickets?id=${encodeURIComponent(ticketId)}`, { scroll: false });
    });
  }

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    const fd = new FormData();
    fd.set("subject", newSubject);
    fd.set("category", newCategory);
    fd.set("priority", newPriority);
    fd.set("relatedTraceId", newTraceId);
    fd.set("relatedProviderId", newProviderId);
    fd.set("body", newBody);

    startCreateTransition(async () => {
      try {
        const result = await createTicket(fd);
        if (!result.ok || !result.ticketId) {
          setCreateError(result.error ?? "Unable to create ticket.");
          return;
        }
        setCreateOpen(false);
        setNewSubject("");
        setNewBody("");
        setNewTraceId("none");
        setNewProviderId("none");
        setDetailNotice({
          tone: "success",
          title: "Ticket opened",
          body: "Your support request has been queued with an SLA timer.",
        });
        router.push(`/tickets?id=${encodeURIComponent(result.ticketId)}`, { scroll: false });
        router.refresh();
      } catch (error) {
        setCreateError(error instanceof Error ? error.message : "Failed to create ticket.");
      }
    });
  }

  function submitReply() {
    if (!activeTicket) return;
    const trimmed = replyBody.trim();
    if (!trimmed) {
      setDetailNotice({
        tone: "warn",
        title: "Reply cannot be empty",
        body: "Enter a message before posting to the thread.",
      });
      return;
    }
    setDetailNotice(null);
    const fd = new FormData();
    fd.set("ticketId", activeTicket.id);
    fd.set("body", trimmed);
    fd.set("isInternal", isAdmin && isInternalNote ? "true" : "false");

    startReplyTransition(async () => {
      try {
        const result = await replyTicket(fd);
        if (!result.ok) {
          setDetailNotice({
            tone: "warn",
            title: "Reply not posted",
            body: result.error ?? "Unable to send reply.",
          });
          return;
        }
        setReplyBody("");
        setIsInternalNote(false);
        setDetailNotice({
          tone: "success",
          title: isAdmin && isInternalNote ? "Internal staff note recorded" : "Reply posted",
          body:
            isAdmin && isInternalNote
              ? "Visible to platform admins only."
              : "Added to the ticket timeline.",
        });
        router.refresh();
      } catch (error) {
        setDetailNotice({
          tone: "warn",
          title: "Reply failed",
          body: error instanceof Error ? error.message : "Unable to post reply.",
        });
      }
    });
  }

  function handleReplySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitReply();
  }

  function handleReplyKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (!replyPending) submitReply();
    }
  }

  function handleTriageSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeTicket || !isAdmin) return;
    setDetailNotice(null);
    const fd = new FormData();
    fd.set("ticketId", activeTicket.id);
    fd.set("status", triageStatus);
    fd.set("priority", triagePriority);
    fd.set("assignedAdminId", triageAssigneeId);

    startTriageTransition(async () => {
      try {
        const result = await updateTicketAdmin(fd);
        if (!result.ok) {
          setDetailNotice({
            tone: "warn",
            title: "Triage update blocked",
            body: result.error ?? "Could not update ticket triage.",
          });
          return;
        }
        setDetailNotice({
          tone: "success",
          title: "Triage updated",
          body: `Saved ${STATUS_LABEL[triageStatus]} · ${PRIORITY_LABEL[triagePriority]} priority.`,
        });
        router.refresh();
      } catch (error) {
        setDetailNotice({
          tone: "warn",
          title: "Triage update failed",
          body: error instanceof Error ? error.message : "Could not update triage.",
        });
      }
    });
  }

  function handleCloseOrReopen(targetStatus: "closed" | "open") {
    if (!activeTicket) return;
    setDetailNotice(null);
    const fd = new FormData();
    fd.set("ticketId", activeTicket.id);
    fd.set("status", targetStatus);

    startLifecycleTransition(async () => {
      try {
        const result = await closeOrReopenTicket(fd);
        if (!result.ok) {
          setDetailNotice({
            tone: "warn",
            title: "Status change blocked",
            body: result.error ?? "Unable to update ticket status.",
          });
          return;
        }
        setDetailNotice({
          tone: "success",
          title: targetStatus === "closed" ? "Ticket closed" : "Ticket reopened",
          body:
            targetStatus === "closed"
              ? "Marked closed. You can reopen it at any time."
              : "Ticket returned to the active queue.",
        });
        router.refresh();
      } catch (error) {
        setDetailNotice({
          tone: "warn",
          title: "Status update failed",
          body: error instanceof Error ? error.message : "Unable to update ticket status.",
        });
      }
    });
  }

  const triageDirty = Boolean(
    activeTicket &&
      (triageStatus !== activeTicket.status ||
        triagePriority !== activeTicket.priority ||
        triageAssigneeId !== (activeTicket.assignedAdminId ?? "")),
  );

  const activeSla = activeTicket ? computeSla(activeTicket, nowMs) : null;
  const activeIsClosedOrResolved = Boolean(
    activeTicket && (activeTicket.status === "closed" || activeTicket.status === "resolved"),
  );

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarMeta}>
          <p className={styles.toolbarTitle}>
            {isAdmin ? "Global triage queue across all workspaces" : "Workspace support queue"}
          </p>
          <p className={styles.toolbarHint}>
            Link failing request traces or upstream providers directly to track SLA turnaround.
          </p>
        </div>
        <div className={styles.toolbarActions}>
          <button type="button" className="btn btn-solid" onClick={openCreateModal}>
            + New ticket
          </button>
        </div>
      </div>

      <section className={styles.metricsStrip} aria-label="Ticket queue metrics">
        <article className={`silk-aurora-card ${styles.metricCard}`}>
          <SilkCanvas />
          <div className={styles.metricHead}>
            <span className={styles.metricLabel}>Open tickets</span>
            <StatusChip tone={metrics.open > 0 ? "warn" : "neutral"} label="Queue" />
          </div>
          <p className={styles.metricValue}>{metrics.open}</p>
          <span className={styles.metricSub}>Awaiting initial triage</span>
        </article>

        <article className={`cg-card ${styles.metricCard}`}>
          <div className={styles.metricHead}>
            <span className={styles.metricLabel}>In progress</span>
            <StatusChip tone="info" label="Active" />
          </div>
          <p className={styles.metricValue}>{metrics.inProgress}</p>
          <span className={styles.metricSub}>{metrics.waitingUser} waiting user reply</span>
        </article>

        <article className={`cg-card ${styles.metricCard}`}>
          <div className={styles.metricHead}>
            <span className={styles.metricLabel}>SLA at risk</span>
            <StatusChip
              tone={metrics.slaAtRisk > 0 ? "danger" : "success"}
              label={metrics.slaAtRisk > 0 ? "Attention" : "On track"}
            />
          </div>
          <p
            className={`${styles.metricValue} ${
              metrics.slaAtRisk > 0 ? styles.metricValueDanger : styles.metricValueOk
            }`}
          >
            {metrics.slaAtRisk}
          </p>
          <span className={styles.metricSub}>Due within 2h or breached</span>
        </article>

        <article className={`cg-card ${styles.metricCard}`}>
          <div className={styles.metricHead}>
            <span className={styles.metricLabel}>Resolved</span>
            <StatusChip tone="success" label="Completed" />
          </div>
          <p className={styles.metricValue}>{metrics.resolved}</p>
          <span className={styles.metricSub}>{tickets.length} total visible</span>
        </article>
      </section>

      <div className={styles.desk}>
        <section className={`cg-card ${styles.queueCard}`} aria-label="Ticket queue">
          <div className={styles.queueHead}>
            <div className={styles.searchWrap}>
              <SearchIcon size={14} className={styles.searchIcon} />
              <input
                type="search"
                className={`input ${styles.searchInput}`}
                aria-label="Search support tickets"
                placeholder="Search TKT-..., subject, trace, user"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.currentTarget.value)}
              />
            </div>

            <Tabs
              items={queueTabs}
              value={statusFilter}
              onChange={(id) => setStatusFilter(id as QueueStatusFilter)}
              ariaLabel="Filter tickets by status"
              size="sm"
              className={styles.queueTabs}
            />
          </div>

          <div
            role="tabpanel"
            id={`panel-${statusFilter}`}
            aria-labelledby={`tab-${statusFilter}`}
          >
            {filteredTickets.length === 0 ? (
              <div className={styles.queueEmpty}>
                <p className={styles.emptyTitle}>No tickets match this view</p>
                <p className={styles.emptyBody}>
                  {tickets.length === 0
                    ? "Open your first ticket to contact gateway engineering or billing support."
                    : "Adjust your search or status filter to inspect other threads."}
                </p>
                {tickets.length === 0 ? (
                  <button type="button" className="btn btn-solid" onClick={openCreateModal}>
                    + New ticket
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setStatusFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <div className={styles.queueList}>
                {filteredTickets.map((ticket) => {
                  const selected = ticket.id === highlightedId;
                  const sla = computeSla(ticket, nowMs);
                  const count = ticket.messageCount ?? 0;
                  return (
                    <button
                      key={ticket.id}
                      type="button"
                      className={styles.ticketItem}
                      aria-pressed={selected}
                      onClick={() => handleSelectTicket(ticket.id)}
                    >
                      <div className={styles.ticketItemTop}>
                        <span className={styles.ticketNumber}>{ticket.ticketNumber}</span>
                        <span className={styles.chipRow}>
                          <StatusChip
                            tone={PRIORITY_TONE[ticket.priority]}
                            label={PRIORITY_LABEL[ticket.priority]}
                          />
                          <StatusChip
                            tone={STATUS_TONE[ticket.status]}
                            label={STATUS_LABEL[ticket.status]}
                          />
                        </span>
                      </div>

                      <p className={styles.ticketSubject}>{ticket.subject}</p>

                      <div className={styles.ticketItemMeta}>
                        <div className={styles.ticketSubMeta}>
                          <span>{CATEGORY_LABEL[ticket.category]}</span>
                          {isAdmin && ticket.userEmail ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{ticket.userEmail}</span>
                            </>
                          ) : null}
                        </div>
                        <span className={styles.msgCount}>
                          {count} {count === 1 ? "msg" : "msgs"}
                        </span>
                      </div>

                      <div className={styles.ticketItemMeta}>
                        <StatusChip tone={sla.tone} label={sla.label} />
                        <span>{formatStamp(ticket.updatedAt)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className={`cg-card ${styles.detailCard}`} aria-label="Ticket conversation">
          {!activeTicket || !activeSla ? (
            <div className={styles.queueEmpty}>
              <p className={styles.emptyTitle}>Select a ticket to view the thread</p>
              <p className={styles.emptyBody}>
                Pick any item from the left queue or open a new support ticket.
              </p>
              <button type="button" className="btn btn-solid" onClick={openCreateModal}>
                + New ticket
              </button>
            </div>
          ) : (
            <>
              <div className={styles.detailHeader}>
                <div className={styles.detailTitleBlock}>
                  <div className={styles.detailEyebrow}>
                    <span className={styles.ticketNumber}>{activeTicket.ticketNumber}</span>
                    <StatusChip
                      tone={STATUS_TONE[activeTicket.status]}
                      label={STATUS_LABEL[activeTicket.status]}
                      dot
                    />
                    <StatusChip
                      tone={PRIORITY_TONE[activeTicket.priority]}
                      label={PRIORITY_LABEL[activeTicket.priority]}
                    />
                    <StatusChip tone={activeSla.tone} label={activeSla.label} />
                    {navPending ? (
                      <span className={styles.pendingNote} role="status">
                        Loading thread...
                      </span>
                    ) : null}
                  </div>
                  <h2 className={styles.detailTitle}>{activeTicket.subject}</h2>
                </div>

                <div className={styles.detailActions}>
                  {activeIsClosedOrResolved ? (
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={lifecyclePending}
                      onClick={() => handleCloseOrReopen("open")}
                    >
                      {lifecyclePending ? "Updating..." : "Reopen ticket"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={lifecyclePending}
                      onClick={() => handleCloseOrReopen("closed")}
                    >
                      {lifecyclePending ? "Updating..." : "Close ticket"}
                    </button>
                  )}
                </div>
              </div>

              {detailNotice ? (
                <InlineNotice tone={detailNotice.tone} title={detailNotice.title}>
                  {detailNotice.body}
                </InlineNotice>
              ) : null}

              <dl className={styles.metaBar} aria-label="Ticket metadata">
                <div className={styles.metaCell}>
                  <dt className={styles.metaKey}>Requester</dt>
                  <dd className={styles.metaVal}>
                    {activeTicket.userEmail ?? activeTicket.userId}
                  </dd>
                </div>

                <div className={styles.metaCell}>
                  <dt className={styles.metaKey}>Category</dt>
                  <dd className={styles.metaVal}>{CATEGORY_LABEL[activeTicket.category]}</dd>
                </div>

                <div className={styles.metaCell}>
                  <dt className={styles.metaKey}>Assigned admin</dt>
                  <dd className={styles.metaVal}>
                    {activeTicket.assignedAdminEmail ?? "Unassigned"}
                  </dd>
                </div>

                <div className={styles.metaCell}>
                  <dt className={styles.metaKey}>SLA deadline</dt>
                  <dd className={styles.metaVal}>{formatStamp(activeTicket.slaDueAt)} UTC</dd>
                </div>

                <div className={styles.metaCell}>
                  <dt className={styles.metaKey}>Linked trace</dt>
                  <dd className={styles.metaVal}>
                    {activeTicket.relatedTraceId ? (
                      <Link
                        className={styles.traceLink}
                        href={`/logs?trace=${encodeURIComponent(activeTicket.relatedTraceId)}`}
                      >
                        {activeTicket.relatedTraceId} →
                      </Link>
                    ) : (
                      "None"
                    )}
                  </dd>
                </div>

                <div className={styles.metaCell}>
                  <dt className={styles.metaKey}>Provider</dt>
                  <dd className={styles.metaVal}>
                    {activeTicket.relatedProviderId
                      ? providerNameMap[activeTicket.relatedProviderId] ??
                        activeTicket.relatedProviderId
                      : "None"}
                  </dd>
                </div>
              </dl>

              {isAdmin ? (
                <form className={styles.triagePanel} onSubmit={handleTriageSubmit}>
                  <div className={styles.triageHead}>
                    <p className={styles.triageTitle}>Admin triage controls</p>
                    <span className={styles.pendingNote}>
                      Created {formatStamp(activeTicket.createdAt)} UTC
                    </span>
                  </div>

                  <div className={styles.triageControls}>
                    <div className="field">
                      <span className="field-label" id="triage-status-label">
                        Status
                      </span>
                      <SelectMenu
                        ariaLabelledBy="triage-status-label"
                        size="sm"
                        options={TRIAGE_STATUS_OPTIONS}
                        value={triageStatus}
                        onChange={(value) => setTriageStatus(value as TicketStatus)}
                      />
                    </div>

                    <div className="field">
                      <span className="field-label" id="triage-priority-label">
                        Priority
                      </span>
                      <SelectMenu
                        ariaLabelledBy="triage-priority-label"
                        size="sm"
                        options={PRIORITY_OPTIONS}
                        value={triagePriority}
                        onChange={(value) => setTriagePriority(value as TicketPriority)}
                      />
                    </div>

                    <div className="field">
                      <span className="field-label" id="triage-assignee-label">
                        Assign admin
                      </span>
                      <SelectMenu
                        ariaLabelledBy="triage-assignee-label"
                        size="sm"
                        options={assigneeOptions}
                        value={triageAssigneeId}
                        onChange={setTriageAssigneeId}
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn btn-solid"
                      disabled={triagePending || !triageDirty}
                    >
                      {triagePending ? "Saving..." : "Apply triage"}
                    </button>
                  </div>
                </form>
              ) : null}

              <div className={styles.threadSection}>
                <h3 className={styles.sectionHeading}>
                  Conversation thread ({activeMessages.length})
                </h3>

                <ol className={styles.threadList}>
                  {activeMessages.map((msg) => {
                    const authorLabel =
                      msg.authorEmail ??
                      (msg.authorName ? msg.authorName : undefined) ??
                      msg.authorId;
                    return (
                      <li
                        key={msg.id}
                        className={styles.messageCard}
                        data-role={msg.authorRole}
                        data-internal={msg.isInternal ? "true" : "false"}
                      >
                        <div className={styles.messageHead}>
                          <div className={styles.authorGroup}>
                            <span className={styles.authorName}>{authorLabel}</span>
                            <span className={styles.roleBadge} data-role={msg.authorRole}>
                              {msg.authorRole === "admin" ? "ADMIN" : "USER"}
                            </span>
                            {msg.isInternal && isAdmin ? (
                              <span className={styles.internalBadge}>
                                Internal Note · Admin only
                              </span>
                            ) : null}
                          </div>
                          <span className={styles.messageTime}>
                            {formatStamp(msg.createdAt)} UTC
                          </span>
                        </div>
                        <p className={styles.messageBody}>{msg.body}</p>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <form
                className={styles.composer}
                data-internal={isAdmin && isInternalNote ? "true" : "false"}
                onSubmit={handleReplySubmit}
              >
                <div className="field">
                  <label htmlFor="ticket-reply-body">
                    {isAdmin && isInternalNote ? "Internal staff note" : "Add reply"}
                  </label>
                  <textarea
                    id="ticket-reply-body"
                    name="body"
                    className={`input ${styles.composerInput}`}
                    rows={4}
                    maxLength={8000}
                    placeholder={
                      isAdmin && isInternalNote
                        ? "Write an internal diagnostic note (hidden from the customer)..."
                        : "Write an update, share trace findings, or respond to support..."
                    }
                    value={replyBody}
                    onChange={(event) => setReplyBody(event.currentTarget.value)}
                    onKeyDown={handleReplyKeyDown}
                  />
                </div>

                {isAdmin ? (
                  <Toggle
                    checked={isInternalNote}
                    onChange={setIsInternalNote}
                    label="Internal staff note"
                    description="Visible only to platform admins and omitted from customer thread views."
                  />
                ) : null}

                <div className={styles.composerFooter}>
                  <span className={styles.composerHint}>Cmd/Ctrl + Enter to post</span>
                  <div className={styles.composerActions}>
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={lifecyclePending}
                      onClick={() => handleCloseOrReopen(activeIsClosedOrResolved ? "open" : "closed")}
                    >
                      {activeIsClosedOrResolved ? "Reopen" : "Close ticket"}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-solid"
                      disabled={replyPending || !replyBody.trim()}
                    >
                      {replyPending
                        ? "Posting..."
                        : isAdmin && isInternalNote
                          ? "Post internal note"
                          : "Post reply"}
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="Open support ticket"
        width={580}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeCreateModal}>
              Cancel
            </button>
            <button
              type="submit"
              form="create-ticket-form"
              className="btn btn-solid"
              disabled={createPending}
            >
              {createPending ? "Submitting..." : "Submit ticket"}
            </button>
          </>
        }
      >
        <form id="create-ticket-form" className={styles.modalForm} onSubmit={handleCreateSubmit}>
          {createError ? (
            <InlineNotice tone="warn" title="Could not open ticket">
              {createError}
            </InlineNotice>
          ) : null}

          <div className="field">
            <label htmlFor="ticket-subject">Subject</label>
            <input
              id="ticket-subject"
              name="subject"
              type="text"
              required
              minLength={3}
              maxLength={200}
              className="input"
              placeholder="e.g. Intermittent 429 burst on Anthropic failover step"
              value={newSubject}
              onChange={(event) => setNewSubject(event.currentTarget.value)}
            />
          </div>

          <div className={styles.formGrid}>
            <div className="field">
              <span className="field-label" id="ticket-category-label">
                Category
              </span>
              <SelectMenu
                ariaLabelledBy="ticket-category-label"
                options={CATEGORY_OPTIONS}
                value={newCategory}
                onChange={(value) => setNewCategory(value as TicketCategory)}
              />
            </div>

            <div className="field">
              <span className="field-label" id="ticket-priority-label">
                Priority
              </span>
              <SelectMenu
                ariaLabelledBy="ticket-priority-label"
                options={PRIORITY_OPTIONS}
                value={newPriority}
                onChange={(value) => setNewPriority(value as TicketPriority)}
              />
            </div>
          </div>

          <p className={styles.slaWindowNote}>
            SLA response window: Urgent 2h / High 8h / Normal 24h / Low 48h
          </p>

          <div className={styles.formGrid}>
            <div className="field">
              <span className="field-label" id="ticket-trace-label">
                Linked trace (optional)
              </span>
              <SelectMenu
                ariaLabelledBy="ticket-trace-label"
                options={traceOptions}
                value={newTraceId}
                onChange={setNewTraceId}
                minMenuWidth={320}
              />
            </div>

            <div className="field">
              <span className="field-label" id="ticket-provider-label">
                Provider (optional)
              </span>
              <SelectMenu
                ariaLabelledBy="ticket-provider-label"
                options={providerOptions}
                value={newProviderId}
                onChange={setNewProviderId}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="ticket-body">Message</label>
            <textarea
              id="ticket-body"
              name="body"
              required
              minLength={3}
              maxLength={8000}
              rows={5}
              className="input"
              placeholder="Describe expected behavior, HTTP status codes, and timestamps..."
              value={newBody}
              onChange={(event) => setNewBody(event.currentTarget.value)}
            />
            <p className="field-hint">
              Include request IDs or provider labels so operations can inspect telemetry faster.
            </p>
          </div>
        </form>
      </Modal>
    </div>
  );
}
