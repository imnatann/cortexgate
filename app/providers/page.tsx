import Link from "next/link";
import { redirect } from "next/navigation";
import ConsoleShell from "@/components/console/ConsoleShell";
import ProvidersManager from "@/components/providers/ProvidersManager";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listEgressIps, listTicketsForViewer } from "@/lib/db/queries";
import { loadProviderSettings } from "@/lib/providers/settings";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "Upstream providers",
  description:
    "Manage gateway upstreams, static egress IP pools, account credentials, and per-model serving prices from one console.",
  path: "/providers",
});

export default async function ProvidersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/auth?next=/providers");
  if (session.role !== "admin") redirect("/dashboard?denied=admin");

  const viewer = { userId: session.userId, role: "admin" as const };
  const [settings, data, egressIps, tickets] = await Promise.all([
    loadProviderSettings(),
    getConsoleData(viewer),
    listEgressIps(),
    listTicketsForViewer(viewer),
  ]);

  const openTicketsCount = tickets.filter(
    (ticket) => ticket.status !== "resolved" && ticket.status !== "closed",
  ).length;

  return (
    <ConsoleShell
      active="/providers"
      title="Upstream providers"
      eyebrow="Admin / Gateway & Static IPs"
      breadcrumb="Console / Providers & Static IPs"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={{ email: session.email, role: session.role }}
      openTicketsCount={openTicketsCount}
      actions={
        <Link className="btn btn-outline" href="/admin">
          Control Tower
        </Link>
      }
    >
      <ProvidersManager settings={settings} egressIps={egressIps} />
    </ConsoleShell>
  );
}
