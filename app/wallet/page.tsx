import * as seo from "@/lib/seo";
import WalletView from "@/components/wallet/WalletView";
import { getCurrentSession } from "@/lib/auth-guard";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Credits wallet and top-up rails",
  description:
    "Top up pay-as-you-go credits with USDC, QRIS or card. Auto-reload, exact per-token settlement, and a full transaction ledger.",
  path: "/wallet",
});

export default async function WalletPage() {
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
    <WalletView
      ledger={data.ledger}
      models={data.models}
      edgeBadge={data.edgeBadge}
      balance={data.balance}
      user={shellUser}
      openTicketsCount={openTicketsCount}
    />
  );
}
