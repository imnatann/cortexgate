import Link from "next/link";
import { redirect } from "next/navigation";
import ConsoleShell from "@/components/console/ConsoleShell";
import TicketsManager from "@/components/tickets/TicketsManager";
import { getCurrentSession } from "@/lib/auth-guard";
import {
  getConsoleData,
  getTicketThread,
  listConsoleUsers,
  listTicketsForViewer,
} from "@/lib/db/queries";
import * as seo from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Support Tickets",
  description:
    "Open support threads linked to gateway request traces and upstream providers with SLA tracking and admin triage.",
  path: "/tickets",
});

export default async function TicketsPage({
  searchParams,
}: {
  searchParams?: Promise<{ id?: string; trace?: string; new?: string }>;
}) {
  const [params, session] = await Promise.all([
    searchParams ? searchParams : Promise.resolve(undefined),
    getCurrentSession(),
  ]);

  if (!session) {
    redirect("/auth?next=/tickets");
  }

  const viewer = { userId: session.userId, role: session.role };
  const [data, tickets, consoleUsers] = await Promise.all([
    getConsoleData(viewer),
    listTicketsForViewer(viewer),
    session.role === "admin" ? listConsoleUsers() : Promise.resolve([]),
  ]);

  const requestedId = params?.id?.trim();
  let selectedThread = requestedId ? await getTicketThread(requestedId, viewer) : null;
  if (!selectedThread && tickets[0]) {
    selectedThread = await getTicketThread(tickets[0].id, viewer);
  }

  const adminUsers = consoleUsers.filter(
    (user) => user.role === "admin" && user.status === "active",
  );
  const openTicketsCount = tickets.filter(
    (ticket) => ticket.status !== "resolved" && ticket.status !== "closed",
  ).length;
  const serverNowIso = new Date().toISOString();

  return (
    <ConsoleShell
      active="/tickets"
      title="Support Tickets"
      eyebrow={session.role === "admin" ? "Operations / Admin Triage" : "Operations / Support Desk"}
      breadcrumb="Console / Support Tickets"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={{ email: session.email, role: session.role }}
      openTicketsCount={openTicketsCount}
      actions={
        <>
          <Link className="btn btn-outline" href="/logs">
            Request logs
          </Link>
          {session.role === "admin" ? (
            <Link className="btn btn-outline" href="/admin">
              Control Tower
            </Link>
          ) : null}
        </>
      }
    >
      <TicketsManager
        currentUser={{
          userId: session.userId,
          email: session.email,
          role: session.role,
        }}
        tickets={tickets}
        selectedThread={selectedThread}
        traces={data.traces}
        providers={data.providers}
        adminUsers={adminUsers}
        serverNowIso={serverNowIso}
        initialTraceId={params?.trace}
        initialCreateOpen={params?.new === "1" || Boolean(params?.trace)}
      />
    </ConsoleShell>
  );
}
