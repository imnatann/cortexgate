import * as seo from "@/lib/seo";
import WalletView from "@/components/wallet/WalletView";
import { getConsoleData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Credits wallet and top-up rails",
  description:
    "Top up pay-as-you-go credits with USDC, QRIS or card. Auto-reload, exact per-token settlement, and a full transaction ledger.",
  path: "/wallet",
});

export default async function WalletPage() {
  const data = await getConsoleData();
  return <WalletView ledger={data.ledger} models={data.models} edgeBadge={data.edgeBadge} />;
}
