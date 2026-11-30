import * as seo from "@/lib/seo";
import Link from "next/link";
import ConsoleShell from "@/components/console/ConsoleShell";
import KeysManager from "@/components/keys/KeysManager";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "API keys and spend caps",
  description:
    "Issue gateway keys, set hard spend caps, rotate credentials and revoke access. Zero retention is enforced at the edge proxy.",
  path: "/keys",
});

export default async function KeysPage() {
  const session = await getCurrentSession();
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
      active="/keys"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={shellUser}
      openTicketsCount={openTicketsCount}
      eyebrow="Console / Developer"
      title="API keys"
      breadcrumb="Console / API keys"
      actions={
        <Link className="btn btn-outline" href="/status">
          Retention attestation
        </Link>
      }
    >
      <div className="stack">
        <KeysManager initialKeys={data.apiKeys} policies={data.policyRows} combos={data.combos} />
      </div>
    </ConsoleShell>
  );
}
