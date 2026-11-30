import * as seo from "@/lib/seo";
import Link from "next/link";
import ConsoleShell from "@/components/console/ConsoleShell";
import TraceInspector from "@/components/logs/TraceInspector";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Request logs and stage timing",
  description:
    "Filter retained request traces by status, model and edge PoP, read stage timing in the waterfall, and export the filtered rows as CSV.",
  path: "/logs",
});

export default async function LogsPage({
  searchParams,
}: {
  searchParams?: Promise<{ trace?: string }>;
}) {
  const [params, session] = await Promise.all([
    searchParams ? searchParams : Promise.resolve(undefined),
    getCurrentSession(),
  ]);
  const viewer = session ? { userId: session.userId, role: session.role } : undefined;
  const [data, tickets] = await Promise.all([
    getConsoleData(viewer),
    viewer ? listTicketsForViewer(viewer) : Promise.resolve([]),
  ]);
  const openTicketsCount = tickets.filter(
    (ticket) => ticket.status !== "resolved" && ticket.status !== "closed",
  ).length;
  const shellUser = session ? { email: session.email, role: session.role } : null;

  return (
    <ConsoleShell
      active="/logs"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={shellUser}
      openTicketsCount={openTicketsCount}
      eyebrow="Console / Developer"
      title="Request logs"
      breadcrumb="Console / Request logs"
      actions={
        <Link className="btn btn-outline" href="/keys">
          Manage API keys
        </Link>
      }
    >
      <div className="stack">
        <TraceInspector
          traces={data.traces}
          models={data.models}
          pops={data.pops}
          initialTraceId={params?.trace}
        />
      </div>
    </ConsoleShell>
  );
}
