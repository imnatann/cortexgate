import * as seo from "@/lib/seo";
import PublisherView from "@/components/publisher/PublisherView";

export const metadata = seo.pageMetadata({
  title: "Publisher Console",
  description:
    "Contribute idle API tiers or self-hosted GPU capacity, track daily USDC earnings, and set automated payout and clearing rules.",
  path: "/publisher",
});

export default function PublisherPage() {
  return <PublisherView />;
}
