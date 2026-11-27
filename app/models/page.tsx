import * as seo from "@/lib/seo";
import ConsoleShell from "@/components/console/ConsoleShell";
import OrderbookTable from "@/components/models/OrderbookTable";
import { avgDiscountPct, catalogModelCount, providers, totalPoolNodes } from "@/lib/data";
import { pct } from "@/lib/format";
import styles from "./models.module.css";

export const metadata = seo.pageMetadata({
  title: "Model orderbook and pooled clearing rates",
  description:
    "Pooled clearing rates for frontier models, with live liquidity, time to first token, per-token pricing, and one endpoint for every model id.",
  path: "/models",
});

function formatInt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export default function ModelsPage() {
  const weight = providers.reduce((sum, provider) => sum + provider.poolNodes, 0);
  const healthyPct =
    providers.reduce((sum, provider) => sum + provider.healthPct * provider.poolNodes, 0) / weight;

  return (
    <ConsoleShell active="/models" variant="workspace" title="Frontier models, cleared per token">
      <div className={styles.page}>
        <header className={styles.pageHead}>
          <div className={styles.pageHeadText}>
            <p className={styles.eyebrow}>Live pooled liquidity</p>
            <h1 className={styles.pageTitle}>Frontier models, cleared per token</h1>
            <p className={styles.intro}>
              Clearing rates pooled across {formatInt(totalPoolNodes)} verified publisher nodes.{" "}
              {catalogModelCount} model IDs route through the same endpoint, billed per token with
              no plan fee.
            </p>
          </div>
          <div className={styles.headMeta}>
            <span className={styles.headStat}>
              <span className={styles.headStatLabel}>Avg discount</span>
              <span className={styles.headStatValue}>-{pct(avgDiscountPct)}</span>
            </span>
            <span className={styles.headStat}>
              <span className={styles.headStatLabel}>Healthy nodes</span>
              <span className={styles.headStatValue}>{pct(healthyPct, 2)}</span>
            </span>
          </div>
        </header>
        <OrderbookTable />
      </div>
    </ConsoleShell>
  );
}
