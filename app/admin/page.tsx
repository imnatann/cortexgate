import Link from "next/link";
import { redirect } from "next/navigation";
import AdminControlTower, { type AdminUserSummary } from "@/components/admin/AdminControlTower";
import ConsoleShell from "@/components/console/ConsoleShell";
import { getCurrentSession } from "@/lib/auth-guard";
import {
  getConsoleData,
  listAnnouncements,
  listAuditLogs,
  listConsoleUsers,
  listEgressIps,
  listTicketsForViewer,
} from "@/lib/db/queries";
import { loadProviderSettings } from "@/lib/providers/settings";
import { pageMetadata } from "@/lib/seo";
import { collectServerHealth } from "@/lib/server-health";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "Control Tower",
  description:
    "Platform server telemetry, user RBAC and wallet controls, static egress IP fleet health, and immutable audit trail.",
  path: "/admin",
});

export default async function AdminPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/auth?next=/admin");
  if (session.role !== "admin") redirect("/dashboard?denied=admin");

  const viewer = { userId: session.userId, role: "admin" as const };
  const [
    data,
    health,
    rawUsers,
    egressIps,
    auditLogs,
    tickets,
    providerSettings,
    announcements,
  ] = await Promise.all([
      getConsoleData(viewer),
      collectServerHealth(),
      listConsoleUsers(),
      listEgressIps(),
      listAuditLogs({ limit: 150 }),
      listTicketsForViewer(viewer),
      loadProviderSettings(),
      listAnnouncements(),
    ]);

  const keyCounts = new Map<string, number>();
  for (const key of data.apiKeys) {
    if (!key.userId) continue;
    keyCounts.set(key.userId, (keyCounts.get(key.userId) ?? 0) + 1);
  }

  const traceCounts = new Map<string, number>();
  for (const trace of data.traces) {
    if (!trace.userId) continue;
    traceCounts.set(trace.userId, (traceCounts.get(trace.userId) ?? 0) + 1);
  }

  // `data.ledger` is ordered newest-first, so the first entry per user holds current balanceAfter.
  const latestBalance = new Map<string, number>();
  for (const entry of data.ledger) {
    if (!entry.userId || latestBalance.has(entry.userId)) continue;
    latestBalance.set(entry.userId, entry.balanceAfter);
  }

  const users: AdminUserSummary[] = rawUsers.map((user) => ({
    ...user,
    apiKeyCount: keyCounts.get(user.id) ?? 0,
    traceCount: traceCounts.get(user.id) ?? 0,
    walletBalance: latestBalance.get(user.id) ?? 0,
  }));

  const openTicketsCount = tickets.filter(
    (ticket) => ticket.status !== "resolved" && ticket.status !== "closed",
  ).length;

  return (
    <ConsoleShell
      active="/admin"
      title="Control Tower"
      eyebrow="Admin / Platform Operations"
      breadcrumb="Console / Control Tower"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={{ email: session.email, role: session.role }}
      openTicketsCount={openTicketsCount}
      actions={
        <>
          <Link className="btn btn-outline" href="/tickets">
            Ticket desk
          </Link>
          <Link className="btn btn-outline" href="/providers">
            Static IPs & Providers
          </Link>
        </>
      }
    >
      <AdminControlTower
        currentUserId={session.userId}
        initialHealth={health}
        users={users}
        traces={data.traces}
        models={data.models}
        egressIps={egressIps}
        auditLogs={auditLogs}
        providerSettings={providerSettings}
        announcements={announcements}
      />
    </ConsoleShell>
  );
}
