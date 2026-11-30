import * as seo from "@/lib/seo";
import ConsoleShell from "@/components/console/ConsoleShell";
import InlineNotice from "@/components/ui/InlineNotice";
import OrderbookTable from "@/components/models/OrderbookTable";
import { getCurrentSession } from "@/lib/auth-guard";
import { catalogModelCount } from "@/lib/data";
import { getConsoleData, listTicketsForViewer } from "@/lib/db/queries";
import { pct } from "@/lib/format";
import styles from "./models.module.css";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Model orderbook and pooled clearing rates",
  description:
    "Pooled clearing rates for frontier models, with live liquidity, time to first token, per-token pricing, and one endpoint for every model id.",
  path: "/models",
});

function formatInt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export default async function ModelsPage() {
  const session = await getCurrentSession();
  const viewer = session ? { userId: session.userId, role: session.role } : undefined;
  const [{ models, providers, balance, edgeBadge }, tickets] = await Promise.all([
    getConsoleData(viewer),
    viewer ? listTicketsForViewer(viewer) : Promise.resolve([]),
  ]);
  const openTicketsCount = tickets.filter(
    (ticket) => ticket.status !== "resolved" && ticket.status !== "closed",
  ).length;
  const shellUser = session ? { email: session.email, role: session.role } : null;

  const poolNodes = providers.reduce((sum, provider) => sum + provider.poolNodes, 0);
  const healthyPct =
    poolNodes > 0
      ? providers.reduce((sum, provider) => sum + provider.healthPct * provider.poolNodes, 0) /
        poolNodes
      : 0;
  // Derived from the rows on screen, so a seeded database reports its own average.
  const avgDiscount = models.length
    ? models.reduce((sum, model) => sum + model.discount, 0) / models.length
    : 0;

  return (
    <ConsoleShell
      active="/models"
      variant="workspace"
      title="Frontier models, cleared per token"
      balance={balance}
      edgeBadge={edgeBadge}
      user={shellUser}
      openTicketsCount={openTicketsCount}
    >
      <div className={styles.page}>
        <header className={styles.pageHead}>
          <div className={styles.pageHeadText}>
            <p className={styles.eyebrow}>Live pooled liquidity</p>
            <h1 className={styles.pageTitle}>Frontier models, cleared per token</h1>
            <p className={styles.intro}>
              Clearing rates pooled across {formatInt(poolNodes)} verified publisher nodes.{" "}
              {catalogModelCount} model IDs route through the same endpoint, billed per token with
              no plan fee.
            </p>
          </div>
          <div className={styles.headMeta}>
            <span className={styles.headStat}>
              <span className={styles.headStatLabel}>Avg discount</span>
              <span className={styles.headStatValue}>-{pct(avgDiscount)}</span>
            </span>
            <span className={styles.headStat}>
              <span className={styles.headStatLabel}>Healthy nodes</span>
              <span className={styles.headStatValue}>{pct(healthyPct, 2)}</span>
            </span>
          </div>
        </header>
        {models.length === 0 ? (
          <InlineNotice tone="warn" title="Orderbook is empty">
            No models are loaded. Run npm run db:seed against the configured database to
            populate the orderbook.
          </InlineNotice>
        ) : (
          <OrderbookTable models={models} />
        )}
      </div>
    </ConsoleShell>
  );
}
