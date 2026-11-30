"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  adjustUserCredits,
  drainOutboxNow,
  resetCircuitBreaker,
  retryDlqJob,
  setUserStatus,
  updateUserRole,
} from "@/app/admin/actions";
import AnnouncementManager from "@/components/admin/AnnouncementManager";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import CopyButton from "@/components/ui/CopyButton";
import InlineNotice from "@/components/ui/InlineNotice";
import Modal from "@/components/ui/Modal";
import Pagination, { paginateItems } from "@/components/ui/Pagination";
import SelectMenu from "@/components/ui/SelectMenu";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import Tabs, { type TabItem } from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { RefreshIcon, SearchIcon } from "@/components/ui/icons";
import type {
  Announcement,
  AuditLogRow,
  ConsoleUserRow,
  EgressIpHealth,
  EgressIpView,
  Model,
  Trace,
  TraceStatus,
} from "@/lib/data";
import { ms, pct, usd } from "@/lib/format";
import type { ProviderSettings } from "@/lib/providers/settings";
import type { ServerHealthSnapshot } from "@/lib/server-health";
import s from "../../app/admin/admin.module.css";

export interface AdminUserSummary extends ConsoleUserRow {
  apiKeyCount: number;
  traceCount: number;
  walletBalance: number;
}

interface AdminControlTowerProps {
  currentUserId: string;
  initialHealth: ServerHealthSnapshot;
  users: AdminUserSummary[];
  traces: Trace[];
  models: Model[];
  egressIps: EgressIpView[];
  auditLogs: AuditLogRow[];
  providerSettings: ProviderSettings[];
  announcements: Announcement[];
}

type AdminTab = "health" | "users" | "fleet" | "announcements" | "audit";

const TABS: TabItem[] = [
  { id: "health", label: "Server & Gateway Health" },
  { id: "users", label: "Users & Wallets" },
  { id: "fleet", label: "Global Traces & Static IP Fleet" },
  { id: "announcements", label: "Announcements" },
  { id: "audit", label: "Audit Log" },
];

const TRACE_TONE: Record<TraceStatus, StatusTone> = {
  "200 OK": "success",
  "CACHE HIT": "info",
  FAILOVER: "warn",
  BLOCKED: "danger",
};

const IP_HEALTH_TONE: Record<EgressIpHealth, StatusTone> = {
  healthy: "success",
  degraded: "warn",
  offline: "danger",
};

function circuitTone(state: string): StatusTone {
  if (state === "closed") return "success";
  if (state === "half_open") return "warn";
  return "danger";
}

function guardrailTone(status: "pass" | "warn" | "block"): StatusTone {
  if (status === "pass") return "success";
  if (status === "warn") return "warn";
  return "danger";
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

function formatMb(mb: number): string {
  if (!Number.isFinite(mb) || mb <= 0) return "0 MB";
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${Math.round(mb)} MB`;
}

function formatUptime(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${remSec}s`;
  return `${mins}m ${remSec}s`;
}

function formatIsoTime(iso: string): string {
  if (!iso) return "--";
  return iso.slice(0, 19).replace("T", " ");
}

function cacheHitPct(hits: number, misses: number): string {
  const total = hits + misses;
  if (total <= 0) return "--";
  return pct((hits / total) * 100);
}

function groupedInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

interface ActionResult {
  ok: boolean;
  summary?: string;
  error?: string;
}

export default function AdminControlTower({
  currentUserId,
  initialHealth,
  users,
  traces,
  models,
  egressIps,
  auditLogs,
  providerSettings,
  announcements,
}: AdminControlTowerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>("health");
  const [health, setHealth] = useState<ServerHealthSnapshot>(initialHealth);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [polling, setPolling] = useState(false);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tone: "success" | "warn"; title: string; detail?: string } | null>(null);

  // Tab 2: Users & Wallets filters and credit modal state
  const [userQuery, setUserQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [userPage, setUserPage] = useState(1);
  const [creditTarget, setCreditTarget] = useState<AdminUserSummary | null>(null);
  const [creditAmount, setCreditAmount] = useState("25");
  const [creditNote, setCreditNote] = useState("Admin credit adjustment");
  const [creditError, setCreditError] = useState<string | null>(null);
  const [creditSubmitting, setCreditSubmitting] = useState(false);

  // Tab 3: Traces filters
  const [traceQuery, setTraceQuery] = useState("");
  const [traceStatus, setTraceStatus] = useState("all");
  const [tracePage, setTracePage] = useState(1);

  // Tab 4: Audit filters
  const [auditQuery, setAuditQuery] = useState("");
  const [auditRoleFilter, setAuditRoleFilter] = useState("all");
  const [auditScopeFilter, setAuditScopeFilter] = useState("all");
  const [auditPage, setAuditPage] = useState(1);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  useEffect(() => {
    setHealth(initialHealth);
  }, [initialHealth]);

  const refreshMetrics = useCallback(async (silent = false) => {
    if (!silent) setPolling(true);
    try {
      const response = await fetch("/api/admin/metrics", { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          body && typeof body === "object" && "error" in body && typeof body.error === "string"
            ? body.error
            : `Metrics endpoint returned HTTP ${response.status}.`,
        );
      }
      const next = (await response.json()) as ServerHealthSnapshot;
      setHealth(next);
    } catch (error) {
      setFeedback({
        tone: "warn",
        title: "Could not refresh server telemetry",
        detail: error instanceof Error ? error.message : "Unknown metrics fetch error.",
      });
    } finally {
      if (!silent) setPolling(false);
    }
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void refreshMetrics(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, refreshMetrics]);

  async function executeAdminAction(
    key: string,
    fn: () => Promise<ActionResult | void>,
    successTitle: string,
    refreshHealth = false,
  ) {
    setPendingKey(key);
    setFeedback(null);
    try {
      const result = await fn();
      if (result && typeof result === "object" && "ok" in result && !result.ok) {
        setFeedback({
          tone: "warn",
          title: "Action could not be completed",
          detail: result.error ?? "Server rejected the request.",
        });
        return;
      }
      setFeedback({
        tone: "success",
        title: successTitle,
        detail:
          result && typeof result === "object" && "summary" in result && result.summary
            ? result.summary
            : undefined,
      });
      startTransition(() => {
        router.refresh();
      });
      if (refreshHealth) {
        await refreshMetrics(true);
      }
    } catch (error) {
      setFeedback({
        tone: "warn",
        title: "Action failed",
        detail: error instanceof Error ? error.message : "Unexpected error occurred.",
      });
    } finally {
      setPendingKey(null);
    }
  }

  const modelById = useMemo(
    () => Object.fromEntries(models.map((entry) => [entry.id, entry])),
    [models],
  );
  const userById = useMemo(
    () => Object.fromEntries(users.map((entry) => [entry.id, entry])),
    [users],
  );

  // Merge known gateway providers with live circuit entries so all providers are visible
  const circuitRows = useMemo(() => {
    const map = new Map<
      string,
      { id: string; label: string; state: string; failures: number; lastError?: string }
    >();
    for (const provider of providerSettings) {
      const live = health.gateway.circuits[provider.id];
      map.set(provider.id, {
        id: provider.id,
        label: provider.label,
        state: live?.state ?? "closed",
        failures: live?.failures ?? 0,
        lastError: live?.lastError,
      });
    }
    for (const [id, live] of Object.entries(health.gateway.circuits)) {
      if (!map.has(id)) {
        map.set(id, {
          id,
          label: id,
          state: live.state,
          failures: live.failures,
          lastError: live.lastError,
        });
      }
    }
    return Array.from(map.values());
  }, [providerSettings, health.gateway.circuits]);

  // Compute per-provider account occupancy for each Static IP
  const ipProviderBreakdown = useMemo(() => {
    const out = new Map<string, Array<{ providerId: string; label: string; used: number; cap: number }>>();
    for (const ip of egressIps) {
      const perProvider: Array<{ providerId: string; label: string; used: number; cap: number }> = [];
      for (const provider of providerSettings) {
        const used = provider.accounts.filter(
          (acct) => acct.egressIpId === ip.id && acct.status !== "disabled",
        ).length;
        if (used > 0) {
          perProvider.push({
            providerId: provider.id,
            label: provider.label,
            used,
            cap: provider.maxAccountsPerIp,
          });
        }
      }
      out.set(ip.id, perProvider);
    }
    return out;
  }, [egressIps, providerSettings]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== "all" && user.role !== roleFilter) return false;
      if (statusFilter !== "all" && user.status !== statusFilter) return false;
      if (!q) return true;
      return (
        user.email.toLowerCase().includes(q) ||
        user.name.toLowerCase().includes(q) ||
        user.id.toLowerCase().includes(q)
      );
    });
  }, [users, userQuery, roleFilter, statusFilter]);
  const pagedUsers = paginateItems(filteredUsers, userPage, 10);

  const filteredTraces = useMemo(() => {
    const q = traceQuery.trim().toLowerCase();
    return traces.filter((trace) => {
      if (traceStatus !== "all" && trace.status !== traceStatus) return false;
      if (!q) return true;
      const owner = trace.userId ? userById[trace.userId] : undefined;
      const modelName = modelById[trace.modelId]?.name ?? trace.modelId;
      return (
        trace.id.toLowerCase().includes(q) ||
        trace.route.toLowerCase().includes(q) ||
        modelName.toLowerCase().includes(q) ||
        (owner?.email.toLowerCase().includes(q) ?? false) ||
        (trace.userId?.toLowerCase().includes(q) ?? false) ||
        (trace.accountLabel?.toLowerCase().includes(q) ?? false) ||
        (trace.egressIpLabel?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [traces, traceQuery, traceStatus, userById, modelById]);
  const pagedTraces = paginateItems(filteredTraces, tracePage, 12);

  const filteredAudits = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditRoleFilter !== "all" && entry.actorRole !== auditRoleFilter) return false;
      if (auditScopeFilter !== "all") {
        const prefixes = auditScopeFilter.split(",");
        if (!prefixes.some((prefix) => entry.action.startsWith(prefix))) return false;
      }
      if (!q) return true;
      const detailText = JSON.stringify(entry.detail ?? {}).toLowerCase();
      return (
        entry.actorEmail.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.targetType.toLowerCase().includes(q) ||
        entry.targetId.toLowerCase().includes(q) ||
        detailText.includes(q)
      );
    });
  }, [auditLogs, auditQuery, auditRoleFilter, auditScopeFilter]);
  const pagedAudits = paginateItems(filteredAudits, auditPage, 15);

  const heapPct =
    health.process.heapTotalMb > 0
      ? Math.round((health.process.heapUsedMb / health.process.heapTotalMb) * 100)
      : 0;
  const hostMemUsedMb = Math.max(0, health.system.totalMemMb - health.system.freeMemMb);
  const hostMemUsedPct =
    health.system.totalMemMb > 0
      ? Math.round((hostMemUsedMb / health.system.totalMemMb) * 100)
      : 0;

  async function submitCreditAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!creditTarget) return;
    const numericAmount = Number(creditAmount);
    if (!Number.isFinite(numericAmount) || numericAmount === 0 || Math.abs(numericAmount) > 10000) {
      setCreditError("Enter a non-zero USD amount between -10,000 and 10,000.");
      return;
    }
    const cleanNote = creditNote.trim();
    if (!cleanNote) {
      setCreditError("Enter an audit reason note for this credit adjustment.");
      return;
    }

    setCreditError(null);
    setCreditSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("userId", creditTarget.id);
      fd.set("amount", String(numericAmount));
      fd.set("note", cleanNote);
      const res = await adjustUserCredits(fd);
      if (res && !res.ok) {
        setCreditError(res.error ?? "Could not adjust wallet balance.");
        return;
      }
      setFeedback({
        tone: "success",
        title: `Adjusted credits for ${creditTarget.email}`,
        detail: `${numericAmount > 0 ? "+" : ""}${usd(numericAmount)} (${cleanNote})`,
      });
      setCreditTarget(null);
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      setCreditError(error instanceof Error ? error.message : "Failed to update credits.");
    } finally {
      setCreditSubmitting(false);
    }
  }

  return (
    <div className={s.page}>
      <div className={s.topBar}>
        <Tabs
          items={TABS}
          value={activeTab}
          onChange={(id) => setActiveTab(id as AdminTab)}
          ariaLabel="Control Tower sections"
        />

        <div className={s.refreshControls}>
          <Toggle
            checked={autoRefresh}
            onChange={setAutoRefresh}
            label="Auto-refresh 5s"
            className={s.refreshToggle}
          />
          <span className={s.pollTimestamp} title="Telemetry snapshot timestamp">
            Updated {formatIsoTime(health.timestamp)} UTC
          </span>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void refreshMetrics(false)}
            disabled={polling}
          >
            <RefreshIcon size={14} />
            <span>{polling ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <InlineNotice tone={feedback.tone} title={feedback.title}>
          <div className={s.noticeDismissRow}>
            {feedback.detail ? <span>{feedback.detail}</span> : null}
            <button
              type="button"
              className={`btn btn-ghost ${s.compactBtn} ${s.dismissBtn}`}
              onClick={() => setFeedback(null)}
            >
              Dismiss
            </button>
          </div>
        </InlineNotice>
      ) : null}

      <dl className={s.platformStrip} aria-label="Platform totals">
        <div className={s.platformCell}>
          <dt className={s.platformLabel}>Total Users</dt>
          <dd className={s.platformValue}>{groupedInt(health.platformTotals.users)}</dd>
          <dd className={s.platformSub}>
            {health.platformTotals.admins} admins · {health.platformTotals.suspendedUsers} suspended
          </dd>
        </div>
        <div className={s.platformCell}>
          <dt className={s.platformLabel}>Open Tickets</dt>
          <dd className={s.platformValue}>{groupedInt(health.platformTotals.openTickets)}</dd>
          <dd className={s.platformSub}>
            {health.platformTotals.breachedTickets > 0
              ? `${health.platformTotals.breachedTickets} SLA breached`
              : "All within SLA"}
          </dd>
        </div>
        <div className={s.platformCell}>
          <dt className={s.platformLabel}>Static Egress IPs</dt>
          <dd className={s.platformValue}>{groupedInt(health.platformTotals.activeEgressIps)}</dd>
          <dd className={s.platformSub}>{egressIps.length} total configured</dd>
        </div>
        <div className={s.platformCell}>
          <dt className={s.platformLabel}>Active Keys</dt>
          <dd className={s.platformValue}>{groupedInt(health.platformTotals.activeKeys)}</dd>
          <dd className={s.platformSub}>Tenant scoped</dd>
        </div>
        <div className={s.platformCell}>
          <dt className={s.platformLabel}>24h Traces</dt>
          <dd className={s.platformValue}>{groupedInt(health.platformTotals.traces24h)}</dd>
          <dd className={s.platformSub}>Zero-retention metadata</dd>
        </div>
        <div className={s.platformCell}>
          <dt className={s.platformLabel}>Queue Backlog</dt>
          <dd className={s.platformValue}>{groupedInt(health.gateway.queue.pending)}</dd>
          <dd className={s.platformSub}>{health.gateway.queue.dlq} in DLQ</dd>
        </div>
      </dl>

      {activeTab === "health" ? (
        <div role="tabpanel" id="panel-health" aria-labelledby="tab-health" className={s.panel}>
          <div className={s.kpiGrid}>
            <article className={`silk-aurora-card ${s.kpiCard}`}>
              <SilkCanvas />
              <div className={s.kpiHead}>
                <span className={s.kpiLabel}>Server Status</span>
                <StatusChip
                  tone={health.postgres.connected ? "success" : "danger"}
                  label={health.postgres.connected ? "Healthy" : "Degraded"}
                  dot
                />
              </div>
              <div className={s.kpiValue}>
                {health.postgres.connected ? "Operational" : "DB Offline"}
              </div>
              <p className={s.kpiSub}>
                Uptime {formatUptime(health.process.uptimeSec)} · {health.process.nodeVersion}
              </p>
            </article>

            <article className={`cg-card ${s.kpiCard}`}>
              <div className={s.kpiHead}>
                <span className={s.kpiLabel}>Process Memory</span>
                <StatusChip
                  tone={heapPct >= 85 ? "warn" : "info"}
                  label={`${heapPct}% heap`}
                />
              </div>
              <div className={s.kpiValue}>{formatMb(health.process.rssMb)}</div>
              <p className={s.kpiSub}>
                Heap {formatMb(health.process.heapUsedMb)} / {formatMb(health.process.heapTotalMb)} · Ext{" "}
                {formatMb(health.process.externalMb)}
              </p>
            </article>

            <article className={`cg-card ${s.kpiCard}`}>
              <div className={s.kpiHead}>
                <span className={s.kpiLabel}>Event Loop P99 Lag</span>
                <StatusChip
                  tone={
                    health.process.eventLoopLagP99Ms > 100
                      ? "danger"
                      : health.process.eventLoopLagP99Ms > 40
                        ? "warn"
                        : "success"
                  }
                  label={health.process.eventLoopLagP99Ms > 40 ? "Elevated" : "Nominal"}
                />
              </div>
              <div className={s.kpiValue}>{ms(health.process.eventLoopLagP99Ms)}</div>
              <p className={s.kpiSub}>
                P50 lag {ms(health.process.eventLoopLagP50Ms)} · 20ms histogram resolution
              </p>
            </article>

            <article className={`cg-card ${s.kpiCard}`}>
              <div className={s.kpiHead}>
                <span className={s.kpiLabel}>Database Pool & Size</span>
                <StatusChip
                  tone={health.postgres.poolWaiting > 0 ? "warn" : "neutral"}
                  label={`${health.postgres.poolWaiting} waiting`}
                />
              </div>
              <div className={s.kpiValue}>
                {health.postgres.activeConnections} / {health.postgres.totalConnections} conns
              </div>
              <p className={s.kpiSub}>
                Size {formatBytes(health.postgres.dbSizeBytes)} · Pool {health.postgres.poolTotal} (
                {health.postgres.poolIdle} idle)
              </p>
            </article>
          </div>

          <section className={s.card} aria-labelledby="env-guardrails-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="env-guardrails-heading">
                  Environment &amp; Staging Guardrails
                </h2>
                <p className={s.cardNote}>
                  Runtime isolation boundaries enforcing separate DB targets, outbound LLM limits,
                  crawler locks, and key prefix segregation.
                </p>
              </div>
              <div className={s.queueHeaderActions}>
                <StatusChip
                  tone={
                    health.environment.isStaging
                      ? "warn"
                      : health.environment.isProduction
                        ? "success"
                        : "info"
                  }
                  label={health.environment.env.toUpperCase()}
                  dot
                />
                <StatusChip
                  tone={health.environment.upstreamMode === "live" && health.environment.isStaging ? "warn" : "neutral"}
                  label={`UPSTREAM: ${health.environment.upstreamMode.toUpperCase()}`}
                />
              </div>
            </div>
            <div className={s.cardBody}>
              <dl className={s.specGrid}>
                <div className={s.specCell}>
                  <dt className={s.specLabel}>Database Target</dt>
                  <dd className={s.specValue}>
                    {health.environment.maskedDbTarget ?? "fixtures fallback"}
                  </dd>
                </div>
                <div className={s.specCell}>
                  <dt className={s.specLabel}>Issued API Key Prefix</dt>
                  <dd className={s.specValue}>{health.environment.keyPrefix}*</dd>
                </div>
                <div className={s.specCell}>
                  <dt className={s.specLabel}>Wallet Deposit / Admin Adjust Cap</dt>
                  <dd className={s.specValue}>
                    ${groupedInt(health.environment.maxDepositUsd)} / $
                    {groupedInt(health.environment.maxAdminAdjustUsd)}
                  </dd>
                </div>
                <div className={s.specCell}>
                  <dt className={s.specLabel}>Crawler &amp; Access Perimeter</dt>
                  <dd className={s.specValue}>
                    {health.environment.noIndex ? "noindex / robots blocked" : "standard indexable"}{" "}
                    ({health.environment.basicAuthEnabled ? "Basic Auth ON" : "Cookie Gate"})
                  </dd>
                </div>
              </dl>
            </div>
            {/* The table is wider than a phone, so this box scrolls; give it a name and a tab stop
                so keyboard users can reach and scroll it. */}
            <div
              className={s.tableWrap}
              role="region"
              aria-label="Environment and staging guardrails"
              tabIndex={0}
            >
              <table className={`${s.table} ${s.guardrailTable}`}>
                <thead>
                  <tr>
                    <th scope="col">Guardrail</th>
                    <th scope="col">Status</th>
                    <th scope="col">Observed State</th>
                    <th scope="col">Policy Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {health.environment.guardrails.map((check) => (
                    <tr key={check.id}>
                      <td className={s.primaryTitle}>{check.label}</td>
                      <td>
                        <StatusChip
                          tone={guardrailTone(check.status)}
                          label={check.status.toUpperCase()}
                        />
                      </td>
                      <td className={s.wrapCell}>{check.summary}</td>
                      <td className={s.wrapCell}>{check.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className={s.splitGrid}>
            <section className={s.card} aria-labelledby="host-runtime-heading">
              <div className={s.cardHead}>
                <div>
                  <h2 className={s.cardTitle} id="host-runtime-heading">
                    Host & Runtime
                  </h2>
                  <p className={s.cardNote}>
                    Node.js process telemetry, CPU load averages, and host OS memory footprint.
                  </p>
                </div>
                <span className={s.cardMeta}>{health.system.platform}</span>
              </div>
              <div className={s.cardBody}>
                <dl className={s.specGrid}>
                  <div className={s.specCell}>
                    <dt className={s.specLabel}>CPU Load Avg (1m / 5m / 15m)</dt>
                    <dd className={s.specValue}>
                      {health.system.loadAvg1m.toFixed(2)} / {health.system.loadAvg5m.toFixed(2)} /{" "}
                      {health.system.loadAvg15m.toFixed(2)}
                    </dd>
                  </div>
                  <div className={s.specCell}>
                    <dt className={s.specLabel}>CPU Cores</dt>
                    <dd className={s.specValue}>{health.system.cpus} vCPU</dd>
                  </div>
                  <div className={s.specCell}>
                    <dt className={s.specLabel}>Host RAM (Free / Total)</dt>
                    <dd className={s.specValue}>
                      {formatMb(health.system.freeMemMb)} / {formatMb(health.system.totalMemMb)} ({hostMemUsedPct}% used)
                    </dd>
                  </div>
                  <div className={s.specCell}>
                    <dt className={s.specLabel}>Process Uptime</dt>
                    <dd className={s.specValue}>{formatUptime(health.process.uptimeSec)}</dd>
                  </div>
                  <div className={s.specCell}>
                    <dt className={s.specLabel}>Node Runtime</dt>
                    <dd className={s.specValue}>{health.process.nodeVersion}</dd>
                  </div>
                  <div className={s.specCell}>
                    <dt className={s.specLabel}>RSS / External</dt>
                    <dd className={s.specValue}>
                      {formatMb(health.process.rssMb)} / {formatMb(health.process.externalMb)}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>

            <section className={s.card} aria-labelledby="pg-tables-heading">
              <div className={s.cardHead}>
                <div>
                  <h2 className={s.cardTitle} id="pg-tables-heading">
                    PostgreSQL Table Stats
                  </h2>
                  <p className={s.cardNote}>
                    Estimated live tuple counts and relation sizes across core schema tables.
                  </p>
                </div>
                <span className={s.cardMeta}>
                  {health.postgres.tables.length} tables
                </span>
              </div>
              {health.postgres.tables.length === 0 ? (
                <p className={s.empty}>
                  {health.postgres.connected
                    ? "No relation statistics returned yet."
                    : "Database is not connected; running in fixture fallback mode."}
                </p>
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead>
                      <tr>
                        <th scope="col">Table</th>
                        <th scope="col" className={s.num}>
                          Rows
                        </th>
                        <th scope="col" className={s.num}>
                          Size
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {health.postgres.tables.map((tbl) => (
                        <tr key={tbl.name}>
                          <td className={s.monoCell}>{tbl.name}</td>
                          <td className={s.num}>{groupedInt(tbl.rows)}</td>
                          <td className={s.num}>{formatBytes(tbl.totalBytes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className={s.card} aria-labelledby="golden-signals-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="golden-signals-heading">
                  Four Golden Signals & Cache Hit Ratios
                </h2>
                <p className={s.cardNote}>
                  In-process HTTP outcomes, latency percentiles (P50/P95/P99), and LRU cache efficiency.
                </p>
              </div>
              <span className={s.cardMeta}>
                {groupedInt(health.gateway.signals.traffic.total)} total requests sampled
              </span>
            </div>
            <div className={s.cardBody}>
              <div className={s.signalStrip}>
                <div className={s.signalBox}>
                  <span className={s.signalLabel}>2xx OK</span>
                  <span className={s.signalValue}>{groupedInt(health.gateway.signals.traffic.ok2xx)}</span>
                </div>
                <div className={s.signalBox}>
                  <span className={s.signalLabel}>4xx Client</span>
                  <span className={s.signalValue}>{groupedInt(health.gateway.signals.traffic.err4xx)}</span>
                </div>
                <div className={s.signalBox}>
                  <span className={s.signalLabel}>5xx Server</span>
                  <span className={s.signalValue}>{groupedInt(health.gateway.signals.traffic.err5xx)}</span>
                </div>
                <div className={s.signalBox}>
                  <span className={s.signalLabel}>429 Rate Limit</span>
                  <span className={s.signalValue}>
                    {groupedInt(health.gateway.signals.traffic.rateLimited429)}
                  </span>
                </div>
              </div>

              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Pipeline Metric</th>
                      <th scope="col" className={s.num}>
                        Samples
                      </th>
                      <th scope="col" className={s.num}>
                        P50
                      </th>
                      <th scope="col" className={s.num}>
                        P95
                      </th>
                      <th scope="col" className={s.num}>
                        P99
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: "Gateway Total", stat: health.gateway.signals.latencyMs.gatewayTotal },
                      { label: "Gateway TTFT", stat: health.gateway.signals.latencyMs.gatewayTtft },
                      { label: "PostgreSQL Query", stat: health.gateway.signals.latencyMs.dbQuery },
                      { label: "Upstream Call", stat: health.gateway.signals.latencyMs.upstream },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className={s.primaryTitle}>{row.label}</td>
                        <td className={s.num}>{groupedInt(row.stat.count)}</td>
                        <td className={s.num}>{ms(row.stat.p50)}</td>
                        <td className={s.num}>{ms(row.stat.p95)}</td>
                        <td className={s.num}>{ms(row.stat.p99)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className={s.cachePair}>
                <div className={s.cacheCard}>
                  <div className={s.cacheHead}>
                    <span className={s.cacheName}>API Key Verification Cache</span>
                    <StatusChip
                      tone="info"
                      label={`Hit ${cacheHitPct(health.gateway.caches.keys.hits, health.gateway.caches.keys.misses)}`}
                    />
                  </div>
                  <span className={s.cacheMeta}>
                    {health.gateway.caches.keys.size} entries · {groupedInt(health.gateway.caches.keys.hits)} hits ·{" "}
                    {groupedInt(health.gateway.caches.keys.misses)} misses
                  </span>
                </div>
                <div className={s.cacheCard}>
                  <div className={s.cacheHead}>
                    <span className={s.cacheName}>Model & Combo Catalog Cache</span>
                    <StatusChip
                      tone="info"
                      label={`Hit ${cacheHitPct(health.gateway.caches.catalog.hits, health.gateway.caches.catalog.misses)}`}
                    />
                  </div>
                  <span className={s.cacheMeta}>
                    {health.gateway.caches.catalog.size} entries · {groupedInt(health.gateway.caches.catalog.hits)} hits ·{" "}
                    {groupedInt(health.gateway.caches.catalog.misses)} misses
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className={s.card} aria-labelledby="circuit-breakers-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="circuit-breakers-heading">
                  Upstream Circuit Breakers
                </h2>
                <p className={s.cardNote}>
                  Per-provider circuit state prevents cascading upstream outage retries. Reset any tripped breaker to resume probing immediately.
                </p>
              </div>
              <span className={s.cardMeta}>{circuitRows.length} providers</span>
            </div>
            <div className={s.cardBody}>
              <div className={s.circuitGrid}>
                {circuitRows.map((breaker) => {
                  const busy = pendingKey === `circuit:${breaker.id}` || isPending;
                  return (
                    <div className={s.circuitCard} key={breaker.id}>
                      <div className={s.circuitHead}>
                        <span className={s.circuitProvider}>
                          <ProviderIcon provider={breaker.id} size={16} />
                          <span>{breaker.label}</span>
                        </span>
                        <StatusChip
                          tone={circuitTone(breaker.state)}
                          label={breaker.state.toUpperCase()}
                          dot
                        />
                      </div>
                      <div className={s.circuitMeta}>
                        <span>Failures: {breaker.failures}</span>
                        <button
                          type="button"
                          className={`btn btn-outline ${s.compactBtn}`}
                          disabled={busy}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("providerId", breaker.id);
                            void executeAdminAction(
                              `circuit:${breaker.id}`,
                              () => resetCircuitBreaker(fd),
                              `Reset circuit breaker for ${breaker.label}`,
                              true,
                            );
                          }}
                        >
                          {pendingKey === `circuit:${breaker.id}` ? "Resetting..." : "Reset Circuit"}
                        </button>
                      </div>
                      {breaker.lastError ? (
                        <p className={s.circuitError}>{breaker.lastError}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className={s.card} aria-labelledby="queue-dlq-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="queue-dlq-heading">
                  Background Queue & DLQ Inspector
                </h2>
                <p className={s.cardNote}>
                  Transactional outbox workers process account usage counters and asynchronous jobs with bounded retries.
                </p>
              </div>
              <div className={s.queueHeaderActions}>
                <StatusChip
                  tone={health.gateway.queue.pending > 0 ? "info" : "neutral"}
                  label={`${health.gateway.queue.pending} pending`}
                />
                <StatusChip
                  tone={health.gateway.queue.dlq > 0 ? "danger" : "success"}
                  label={`${health.gateway.queue.dlq} DLQ`}
                />
                <button
                  type="button"
                  className={`btn btn-solid ${s.compactBtn}`}
                  disabled={pendingKey === "drain-outbox" || isPending}
                  onClick={() =>
                    void executeAdminAction(
                      "drain-outbox",
                      () => drainOutboxNow(),
                      "Drained background outbox queue",
                      true,
                    )
                  }
                >
                  {pendingKey === "drain-outbox" ? "Draining..." : "Drain Queue Now"}
                </button>
              </div>
            </div>

            {health.gateway.queue.dlqJobs.length === 0 ? (
              <p className={s.empty}>No failed jobs in the dead-letter queue.</p>
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Job ID</th>
                      <th scope="col">Topic</th>
                      <th scope="col" className={s.num}>
                        Attempts
                      </th>
                      <th scope="col">Last Error</th>
                      <th scope="col">Created</th>
                      <th scope="col">
                        <span className="cg-visually-hidden">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {health.gateway.queue.dlqJobs.map((job) => (
                      <tr key={job.id}>
                        <td className={s.monoCell}>{job.id}</td>
                        <td className={s.monoCell}>{job.topic}</td>
                        <td className={s.num}>
                          {job.attempts} / {job.maxAttempts}
                        </td>
                        <td className={s.wrapCell}>{job.lastError ?? "No error recorded"}</td>
                        <td className={s.monoCell}>{formatIsoTime(job.createdAt)}</td>
                        <td>
                          <div className={s.rowActions}>
                            <button
                              type="button"
                              className={`btn btn-outline ${s.compactBtn}`}
                              disabled={pendingKey === `retry:${job.id}` || isPending}
                              onClick={() => {
                                const fd = new FormData();
                                fd.set("jobId", job.id);
                                void executeAdminAction(
                                  `retry:${job.id}`,
                                  () => retryDlqJob(fd),
                                  `Re-queued job ${job.id}`,
                                  true,
                                );
                              }}
                            >
                              {pendingKey === `retry:${job.id}` ? "Retrying..." : "Retry Job"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === "users" ? (
        <div role="tabpanel" id="panel-users" aria-labelledby="tab-users" className={s.panel}>
          <section className={s.card} aria-labelledby="users-directory-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="users-directory-heading">
                  Console Users & Wallets
                </h2>
                <p className={s.cardNote}>
                  Manage tenant RBAC roles, account status, and advisory-locked wallet balance adjustments.
                </p>
              </div>
              <span className={s.cardMeta}>
                {filteredUsers.length} of {users.length} users
              </span>
            </div>

            <div className={s.filterBar}>
              <div className={s.searchWrap}>
                <span className={s.searchIcon} aria-hidden="true">
                  <SearchIcon size={14} />
                </span>
                <input
                  type="search"
                  className={s.searchInput}
                  aria-label="Filter users by email, name, or ID"
                  placeholder="Search email, name, or usr_..."
                  value={userQuery}
                  onChange={(e) => {
                    setUserQuery(e.currentTarget.value);
                    setUserPage(1);
                  }}
                />
              </div>
              <div className={s.filterGroup}>
                <SelectMenu
                  ariaLabel="Filter by role"
                  size="sm"
                  minMenuWidth={130}
                  value={roleFilter}
                  onChange={(val) => {
                    setRoleFilter(val);
                    setUserPage(1);
                  }}
                  options={[
                    { value: "all", label: "All roles" },
                    { value: "admin", label: "Admin" },
                    { value: "user", label: "User" },
                  ]}
                />
                <SelectMenu
                  ariaLabel="Filter by status"
                  size="sm"
                  minMenuWidth={140}
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    setUserPage(1);
                  }}
                  options={[
                    { value: "all", label: "All statuses" },
                    { value: "active", label: "Active" },
                    { value: "suspended", label: "Suspended" },
                  ]}
                />
              </div>
            </div>

            {pagedUsers.items.length === 0 ? (
              <p className={s.empty}>No users match the current filter.</p>
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Email</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                      <th scope="col" className={s.num}>
                        API Keys
                      </th>
                      <th scope="col" className={s.num}>
                        Traces
                      </th>
                      <th scope="col" className={s.num}>
                        Wallet Balance
                      </th>
                      <th scope="col">Created</th>
                      <th scope="col">
                        <span className="cg-visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedUsers.items.map((user) => {
                      const isSelf = user.id === currentUserId;
                      const nextRole = user.role === "admin" ? "user" : "admin";
                      const nextStatus = user.status === "active" ? "suspended" : "active";
                      return (
                        <tr key={user.id}>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.primaryTitle}>
                                {user.email} {isSelf ? "(You)" : ""}
                              </span>
                              <span className={s.primarySub}>
                                {user.name || "Unnamed"} · {user.id}
                              </span>
                            </div>
                          </td>
                          <td>
                            <StatusChip
                              tone={user.role === "admin" ? "info" : "neutral"}
                              label={user.role}
                            />
                          </td>
                          <td>
                            <StatusChip
                              tone={user.status === "active" ? "success" : "danger"}
                              label={user.status}
                              dot
                            />
                          </td>
                          <td className={s.num}>{user.apiKeyCount}</td>
                          <td className={s.num}>{user.traceCount}</td>
                          <td className={s.num}>{usd(user.walletBalance)}</td>
                          <td className={s.monoCell}>{user.createdAt}</td>
                          <td>
                            <div className={s.rowActions}>
                              <button
                                type="button"
                                className={`btn btn-outline ${s.compactBtn}`}
                                disabled={isSelf || pendingKey === `role:${user.id}` || isPending}
                                title={
                                  isSelf
                                    ? "You cannot change your own role"
                                    : user.role === "admin"
                                      ? "Demote to user"
                                      : "Promote to admin"
                                }
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("userId", user.id);
                                  fd.set("role", nextRole);
                                  void executeAdminAction(
                                    `role:${user.id}`,
                                    () => updateUserRole(fd),
                                    `Updated role for ${user.email} to ${nextRole}`,
                                  );
                                }}
                              >
                                {user.role === "admin" ? "Make User" : "Make Admin"}
                              </button>

                              <button
                                type="button"
                                className={`btn btn-outline ${s.compactBtn}`}
                                disabled={isSelf || pendingKey === `status:${user.id}` || isPending}
                                title={isSelf ? "You cannot suspend your own account" : undefined}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("userId", user.id);
                                  fd.set("status", nextStatus);
                                  void executeAdminAction(
                                    `status:${user.id}`,
                                    () => setUserStatus(fd),
                                    `${nextStatus === "suspended" ? "Suspended" : "Activated"} ${user.email}`,
                                  );
                                }}
                              >
                                {user.status === "active" ? "Suspend" : "Activate"}
                              </button>

                              <button
                                type="button"
                                className={`btn btn-solid ${s.compactBtn}`}
                                onClick={() => {
                                  setCreditTarget(user);
                                  setCreditAmount("25");
                                  setCreditNote("Admin credit grant");
                                  setCreditError(null);
                                }}
                              >
                                + Adjust Credits
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredUsers.length > 10 ? (
              <div className={s.paginationWrap}>
                <Pagination
                  page={pagedUsers.page}
                  pageSize={10}
                  totalItems={filteredUsers.length}
                  onPageChange={setUserPage}
                  itemLabel="users"
                />
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {activeTab === "fleet" ? (
        <div role="tabpanel" id="panel-fleet" aria-labelledby="tab-fleet" className={s.panel}>
          <section className={s.card} aria-labelledby="ip-fleet-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="ip-fleet-heading">
                  Static Egress IP Fleet
                </h2>
                <p className={s.cardNote}>
                  Outbound IP fleet occupancy across upstream providers, transport mode, and live probe latency.
                </p>
              </div>
              <Link href="/providers" className="btn btn-outline">
                Configure IP Pool
              </Link>
            </div>

            {egressIps.length === 0 ? (
              <p className={s.empty}>No static egress IPs registered yet.</p>
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Label</th>
                      <th scope="col">IP Address</th>
                      <th scope="col">Region</th>
                      <th scope="col">Mode</th>
                      <th scope="col">Occupancy Across Providers</th>
                      <th scope="col" className={s.num}>
                        Latency
                      </th>
                      <th scope="col">Health</th>
                      <th scope="col">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {egressIps.map((ip) => {
                      const breakdown = ipProviderBreakdown.get(ip.id) ?? [];
                      return (
                        <tr key={ip.id}>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.primaryTitle}>{ip.label}</span>
                              <span className={s.primarySub}>
                                {ip.maskedProxyUrl ?? (ip.notes || "Direct NIC binding")}
                              </span>
                            </div>
                          </td>
                          <td className={s.monoCell}>{ip.ipAddress}</td>
                          <td className={s.monoCell}>{ip.region}</td>
                          <td>
                            <StatusChip
                              tone={ip.mode === "proxy_url" ? "info" : "neutral"}
                              label={ip.mode === "proxy_url" ? "Proxy" : "Local NIC"}
                            />
                          </td>
                          <td>
                            <div className={s.tagList}>
                              <span className={s.microTag}>
                                {ip.assignedAccountCount ?? 0} / {ip.maxAccountsGlobal} global
                              </span>
                              {breakdown.map((entry) => (
                                <span key={entry.providerId} className={s.microTag}>
                                  {entry.label}: {entry.used}/{entry.cap}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className={s.num}>
                            {ip.lastLatencyMs !== null ? ms(ip.lastLatencyMs) : "--"}
                          </td>
                          <td>
                            <StatusChip
                              tone={IP_HEALTH_TONE[ip.healthStatus]}
                              label={ip.healthStatus}
                              dot
                            />
                          </td>
                          <td>
                            <StatusChip
                              tone={ip.enabled ? "success" : "neutral"}
                              label={ip.enabled ? "Enabled" : "Disabled"}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={s.card} aria-labelledby="global-traces-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="global-traces-heading">
                  Cross-Tenant Global Traces
                </h2>
                <p className={s.cardNote}>
                  Recent gateway requests across every tenant, including matched upstream account and static egress IP.
                </p>
              </div>
              <span className={s.cardMeta}>
                {filteredTraces.length} of {traces.length} traces
              </span>
            </div>

            <div className={s.filterBar}>
              <div className={s.searchWrap}>
                <span className={s.searchIcon} aria-hidden="true">
                  <SearchIcon size={14} />
                </span>
                <input
                  type="search"
                  className={s.searchInput}
                  aria-label="Filter global traces"
                  placeholder="Search req_..., user email, account, IP, or model..."
                  value={traceQuery}
                  onChange={(e) => {
                    setTraceQuery(e.currentTarget.value);
                    setTracePage(1);
                  }}
                />
              </div>
              <SelectMenu
                ariaLabel="Filter trace status"
                size="sm"
                minMenuWidth={140}
                value={traceStatus}
                onChange={(val) => {
                  setTraceStatus(val);
                  setTracePage(1);
                }}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "200 OK", label: "200 OK" },
                  { value: "CACHE HIT", label: "CACHE HIT" },
                  { value: "FAILOVER", label: "FAILOVER" },
                  { value: "BLOCKED", label: "BLOCKED" },
                ]}
              />
            </div>

            {pagedTraces.items.length === 0 ? (
              <p className={s.empty}>No traces match the current filter.</p>
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">User</th>
                      <th scope="col">Request ID</th>
                      <th scope="col">Route / Model</th>
                      <th scope="col">Upstream Account</th>
                      <th scope="col">Static IP</th>
                      <th scope="col" className={s.num}>
                        TTFT
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col" className={s.num}>
                        Cost
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedTraces.items.map((trace) => {
                      const owner = trace.userId ? userById[trace.userId] : undefined;
                      const modelName = modelById[trace.modelId]?.name ?? trace.modelId;
                      return (
                        <tr key={trace.id}>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.primaryTitle}>
                                {owner?.email ?? trace.userId ?? "Unscoped"}
                              </span>
                              <span className={s.primarySub}>{trace.pop}</span>
                            </div>
                          </td>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.monoCell}>{trace.id}</span>
                              <span className={s.primarySub}>{trace.time}</span>
                            </div>
                          </td>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.primaryTitle}>{modelName}</span>
                              <span className={s.primarySub}>{trace.route}</span>
                            </div>
                          </td>
                          <td className={s.monoCell}>{trace.accountLabel ?? "--"}</td>
                          <td>
                            {trace.egressIpLabel ? (
                              <span className={s.microTag} title={trace.egressIpId ?? undefined}>
                                {trace.egressIpLabel}
                              </span>
                            ) : (
                              <span className={s.primarySub}>Direct</span>
                            )}
                          </td>
                          <td className={s.num}>{ms(trace.ttftMs)}</td>
                          <td>
                            <StatusChip tone={TRACE_TONE[trace.status]} label={trace.status} />
                          </td>
                          <td className={s.num}>
                            {trace.cost === 0 ? usd(0) : usd(trace.cost, 6)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredTraces.length > 12 ? (
              <div className={s.paginationWrap}>
                <Pagination
                  page={pagedTraces.page}
                  pageSize={12}
                  totalItems={filteredTraces.length}
                  onPageChange={setTracePage}
                  itemLabel="traces"
                />
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {activeTab === "announcements" ? (
        <div role="tabpanel" id="panel-announcements" aria-labelledby="tab-announcements" className={s.panel}>
          <AnnouncementManager announcements={announcements} />
        </div>
      ) : null}

      {activeTab === "audit" ? (
        <div role="tabpanel" id="panel-audit" aria-labelledby="tab-audit" className={s.panel}>
          <section className={s.card} aria-labelledby="audit-stream-heading">
            <div className={s.cardHead}>
              <div>
                <h2 className={s.cardTitle} id="audit-stream-heading">
                  Immutable Audit Log
                </h2>
                <p className={s.cardNote}>
                  Chronological record of RBAC mutations, credit adjustments, static IP assignments, and ticket triage.
                </p>
              </div>
              <span className={s.cardMeta}>
                {filteredAudits.length} of {auditLogs.length} events
              </span>
            </div>

            <div className={s.filterBar}>
              <div className={s.searchWrap}>
                <span className={s.searchIcon} aria-hidden="true">
                  <SearchIcon size={14} />
                </span>
                <input
                  type="search"
                  className={s.searchInput}
                  aria-label="Filter audit events"
                  placeholder="Search actor email, action, target ID, or JSON detail..."
                  value={auditQuery}
                  onChange={(e) => {
                    setAuditQuery(e.currentTarget.value);
                    setAuditPage(1);
                  }}
                />
              </div>
              <div className={s.filterGroup}>
                <SelectMenu
                  ariaLabel="Filter audit domain"
                  size="sm"
                  minMenuWidth={150}
                  value={auditScopeFilter}
                  onChange={(val) => {
                    setAuditScopeFilter(val);
                    setAuditPage(1);
                  }}
                  options={[
                    { value: "all", label: "All action scopes" },
                    { value: "user.", label: "User & wallet" },
                    { value: "egress_ip.", label: "Static Egress IPs" },
                    { value: "account.", label: "Provider accounts" },
                    { value: "provider.", label: "Provider settings" },
                    { value: "circuit_breaker.", label: "Circuit breakers" },
                    { value: "dlq_job.,outbox.", label: "Queue / DLQ" },
                    { value: "ticket.", label: "Support tickets" },
                  ]}
                />
                <SelectMenu
                  ariaLabel="Filter actor role"
                  size="sm"
                  minMenuWidth={120}
                  value={auditRoleFilter}
                  onChange={(val) => {
                    setAuditRoleFilter(val);
                    setAuditPage(1);
                  }}
                  options={[
                    { value: "all", label: "All roles" },
                    { value: "admin", label: "Admin" },
                    { value: "user", label: "User" },
                  ]}
                />
              </div>
            </div>

            {pagedAudits.items.length === 0 ? (
              <p className={s.empty}>No audit events match the current filter.</p>
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Time</th>
                      <th scope="col">Actor</th>
                      <th scope="col">Role</th>
                      <th scope="col">Action</th>
                      <th scope="col">Target</th>
                      <th scope="col">Details JSON</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedAudits.items.map((log) => {
                      const compactJson = JSON.stringify(log.detail ?? {});
                      const prettyJson = JSON.stringify(log.detail ?? {}, null, 2);
                      const isExpanded = expandedAuditId === log.id;
                      return (
                        <tr key={log.id}>
                          <td className={s.monoCell}>{formatIsoTime(log.createdAt)}</td>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.primaryTitle}>{log.actorEmail}</span>
                              <span className={s.primarySub}>{log.actorUserId}</span>
                            </div>
                          </td>
                          <td>
                            <StatusChip
                              tone={log.actorRole === "admin" ? "info" : "neutral"}
                              label={log.actorRole}
                            />
                          </td>
                          <td>
                            <span className={s.microTag}>{log.action}</span>
                          </td>
                          <td>
                            <div className={s.primaryCell}>
                              <span className={s.monoCell}>{log.targetId}</span>
                              <span className={s.primarySub}>{log.targetType}</span>
                            </div>
                          </td>
                          <td>
                            <div className={s.jsonPreview}>
                              <div className={s.rowActions} style={{ justifyContent: "flex-start" }}>
                                <button
                                  type="button"
                                  className={`btn btn-ghost ${s.compactBtn}`}
                                  onClick={() =>
                                    setExpandedAuditId((cur) => (cur === log.id ? null : log.id))
                                  }
                                >
                                  {isExpanded ? "Hide JSON" : "Inspect JSON"}
                                </button>
                                <CopyButton value={prettyJson} label="Copy" variant="ghost" />
                              </div>
                              {isExpanded ? (
                                <pre className={s.jsonPre}>{prettyJson}</pre>
                              ) : (
                                <span className={s.wrapCell}>{compactJson}</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredAudits.length > 15 ? (
              <div className={s.paginationWrap}>
                <Pagination
                  page={pagedAudits.page}
                  pageSize={15}
                  totalItems={filteredAudits.length}
                  onPageChange={setAuditPage}
                  itemLabel="events"
                />
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      <Modal
        open={creditTarget !== null}
        onClose={() => {
          if (!creditSubmitting) setCreditTarget(null);
        }}
        title="Adjust user wallet credits"
        width={480}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={creditSubmitting}
              onClick={() => setCreditTarget(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-adjust-credits-form"
              className="btn btn-solid"
              disabled={creditSubmitting}
            >
              {creditSubmitting ? "Applying..." : "Apply adjustment"}
            </button>
          </>
        }
      >
        {creditTarget ? (
          <form
            id="admin-adjust-credits-form"
            className={s.modalForm}
            onSubmit={submitCreditAdjustment}
          >
            <div className={s.modalSummary}>
              <div className={s.primaryCell}>
                <span className={s.primaryTitle}>{creditTarget.email}</span>
                <span className={s.primarySub}>{creditTarget.id}</span>
              </div>
              <div className={s.primaryCell}>
                <span className={s.specLabel}>Current Balance</span>
                <span className={s.monoCell}>{usd(creditTarget.walletBalance)}</span>
              </div>
            </div>

            {creditError ? (
              <InlineNotice tone="warn" title={creditError} />
            ) : null}

            <div className="field">
              <label htmlFor="admin-credit-amount">USD Adjustment (positive or negative)</label>
              <input
                id="admin-credit-amount"
                className="input mono"
                type="number"
                step="0.01"
                min={-10000}
                max={10000}
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.currentTarget.value)}
                required
              />
              <div className={s.presetRow}>
                {["10", "50", "100", "-10"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`btn btn-outline ${s.compactBtn}`}
                    onClick={() => setCreditAmount(preset)}
                  >
                    {Number(preset) > 0 ? `+$${preset}` : `-$${Math.abs(Number(preset))}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="admin-credit-note">Audit Reason Note</label>
              <input
                id="admin-credit-note"
                className="input"
                type="text"
                maxLength={120}
                value={creditNote}
                onChange={(e) => setCreditNote(e.currentTarget.value)}
                placeholder="Promotional grant, refund credit, or correction"
                required
              />
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
