import * as seo from "@/lib/seo";
import CombosStudio from "@/components/combos/CombosStudio";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Combos Studio for pooled model aliases",
  description:
    "Bundle pooled models behind one alias with ordered failover, sticky prompt caching, a reasoning clamp, and per-route budget caps.",
  path: "/combos",
});

export default async function CombosPage() {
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
    <CombosStudio
      combos={data.combos}
      models={data.models}
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={shellUser}
      openTicketsCount={openTicketsCount}
    />
  );
}
