import { redirect } from "next/navigation";
import * as seo from "@/lib/seo";
import PublisherView from "@/components/publisher/PublisherView";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Publisher Console",
  description:
    "Contribute idle API tiers or self-hosted GPU capacity, track daily USDC earnings, and set automated payout and clearing rules.",
  path: "/publisher",
});

export default async function PublisherPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/auth?next=/publisher");
  if (session.role !== "admin") redirect("/dashboard?denied=admin");

  const viewer = { userId: session.userId, role: "admin" as const };
  const [data, tickets] = await Promise.all([
    getConsoleData(viewer),
    listTicketsForViewer(viewer),
  ]);
  const openTicketsCount = tickets.filter(
    (ticket) => ticket.status !== "resolved" && ticket.status !== "closed",
  ).length;

  return (
    <PublisherView
      nodes={data.nodes}
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      user={{ email: session.email, role: session.role }}
      openTicketsCount={openTicketsCount}
    />
  );
}
