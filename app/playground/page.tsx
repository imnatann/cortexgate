import * as seo from "@/lib/seo";
import ConsoleShell from "@/components/console/ConsoleShell";
import PlaygroundWorkspace from "@/components/playground/PlaygroundWorkspace";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Playground for side-by-side model routes",
  description:
    "Send one prompt to two routes, stream both replies, and read the pool, cache, and savings headers behind each answer in the browser.",
  path: "/playground",
});

export default async function PlaygroundPage() {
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
      active="/playground"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={shellUser}
      openTicketsCount={openTicketsCount}
      title="Playground"
      eyebrow="Arena"
      variant="workspace"
    >
      <PlaygroundWorkspace combos={data.combos} models={data.models} />
    </ConsoleShell>
  );
}
