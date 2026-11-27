import * as seo from "@/lib/seo";
import PublisherView from "@/components/publisher/PublisherView";
import { getConsoleData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Publisher Console",
  description:
    "Contribute idle API tiers or self-hosted GPU capacity, track daily USDC earnings, and set automated payout and clearing rules.",
  path: "/publisher",
});

export default async function PublisherPage() {
  const data = await getConsoleData();
  return <PublisherView nodes={data.nodes} balance={data.balance} edgeBadge={data.edgeBadge} />;
}
