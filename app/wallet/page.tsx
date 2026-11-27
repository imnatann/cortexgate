import * as seo from "@/lib/seo";
import WalletView from "@/components/wallet/WalletView";

export const metadata = seo.pageMetadata({
  title: "Credits wallet and top-up rails",
  description:
    "Top up pay-as-you-go credits with USDC, QRIS or card. Auto-reload, exact per-token settlement, and a full transaction ledger.",
  path: "/wallet",
});

export default function WalletPage() {
  return <WalletView />;
}
