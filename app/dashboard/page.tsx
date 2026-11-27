import * as seo from "@/lib/seo";
import Link from "next/link";
import ConsoleShell from "@/components/console/ConsoleShell";
import ThroughputCard from "@/components/dashboard/ThroughputCard";
import TraceTable from "@/components/dashboard/TraceTable";
import { claudeTokensUnlocked, dashboardKpi } from "@/lib/data";
import { getConsoleData } from "@/lib/db/queries";
import { compactTokens, ms, pct, usd } from "@/lib/format";
import styles from "./dashboard.module.css";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Gateway overview and live request traces",
  description:
    "Credit balance, 24 hour token volume, list-price savings, edge overhead, throughput chart, active server-side combos and live request traces.",
  path: "/dashboard",
});

export default async function DashboardPage() {
  const data = await getConsoleData();
  const modelById = Object.fromEntries(data.models.map((model) => [model.id, model]));
  const activeCombos = data.combos.filter((combo) => combo.status === "active");
  return (
    <ConsoleShell
      active="/dashboard"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      title="Gateway overview"
      eyebrow="Console"
      breadcrumb="Console / Overview"
      actions={
        <>
          <Link className="btn btn-outline" href="/combos">
            Create combo
          </Link>
          <Link className="btn btn-solid" href="/keys">
            + New API key
          </Link>
        </>
      }
    >
      <div className={styles.page}>
        <dl className={styles.kpiStrip} aria-label="Account metrics for the last 24 hours">
          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>Available credit</dt>
            <dd className={styles.kpiValue}>{usd(dashboardKpi.availableCreditUsd)}</dd>
            <dd className={styles.kpiDelta}>
              <span className={styles.kpiNote}>
                About {compactTokens(claudeTokensUnlocked)} Claude tokens at the pool rate
              </span>
            </dd>
          </div>

          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>24h token volume</dt>
            <dd className={styles.kpiValue}>{compactTokens(dashboardKpi.volume24h)}</dd>
            <dd className={styles.kpiDelta}>
              <span className={styles.kpiPositive}>
                <span aria-hidden="true">▲</span> +{pct(dashboardKpi.volumeDeltaPct)}
              </span>
              <span className={styles.kpiNote}>vs yesterday</span>
            </dd>
          </div>

          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>Saved vs list price</dt>
            <dd className={styles.kpiValue}>{usd(dashboardKpi.saved24hUsd)}</dd>
            <dd className={styles.kpiDelta}>
              <span className={styles.kpiTag}>-{pct(dashboardKpi.savedPct, 0)} avg</span>
              <span className={styles.kpiNote}>
                list spend {usd(dashboardKpi.listSpend24hUsd)}
              </span>
            </dd>
          </div>

          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>P99 edge overhead</dt>
            <dd className={styles.kpiValue}>{ms(dashboardKpi.p99EdgeMs)}</dd>
            <dd className={styles.kpiDelta}>
              <span className={styles.kpiNote}>
                <span className="mono">{pct(dashboardKpi.cacheHitPct)}</span> sticky cache hit
                rate
              </span>
            </dd>
          </div>
        </dl>

        <div className={styles.row2}>
          <ThroughputCard />

          <section className={`card ${styles.combosCard}`} aria-labelledby="combos-title">
            <header className={styles.panelHead}>
              <div className={styles.panelHeadText}>
                <h2 className={styles.panelTitle} id="combos-title">
                  Active server-side combos
                </h2>
                <p className={styles.panelNote}>
                  Failover armed over {activeCombos[0]?.steps.length ?? 0} models per chain.
                </p>
              </div>
              <span className={styles.panelMeta}>{dashboardKpi.activeCombos} active</span>
            </header>

            <div className={styles.comboTableWrap}>
              <table className={styles.comboTable}>
                <caption className="cg-visually-hidden">
                  Active combos with routing chain, requests in flight, cache hit rate and average
                  time to first token.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Combo</th>
                    <th scope="col" className={styles.numHead}>
                      Req/s
                    </th>
                    <th scope="col" className={styles.numHead}>
                      Cache
                    </th>
                    <th scope="col" className={styles.numHead}>
                      TTFT
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeCombos.map((combo) => (
                    <tr key={combo.id}>
                      <td className={styles.comboCell}>
                        <Link className={styles.comboAlias} href="/combos">
                          {combo.name}
                        </Link>
                        <span className={styles.comboChain}>
                          {combo.steps.map((step, index) => (
                            <span className={styles.chainStep} key={`${combo.id}-${step.modelId}`}>
                              {modelById[step.modelId]?.name ?? step.modelId}
                              {index < combo.steps.length - 1 ? (
                                <span aria-hidden="true">→</span>
                              ) : null}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className={`${styles.comboNum} mono`}>{combo.activeRequests}</td>
                      <td className={`${styles.comboNum} mono`}>{pct(combo.cacheHitPct)}</td>
                      <td className={`${styles.comboNum} mono`}>{ms(combo.avgTtftMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className={styles.panelFoot}>
              <span className={styles.panelFootNote}>Req/s counts calls in flight.</span>
              <Link className={styles.comboLink} href="/combos">
                Manage combos <span aria-hidden="true">→</span>
              </Link>
            </footer>
          </section>
        </div>

        <TraceTable traces={data.traces} models={data.models} />
      </div>
    </ConsoleShell>
  );
}
