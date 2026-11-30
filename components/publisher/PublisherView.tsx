"use client";

import { useState } from "react";
import ConsoleShell, { type ConsoleShellUser } from "@/components/console/ConsoleShell";
import type { EdgeBadge } from "@/lib/db/queries";
import InlineNotice from "@/components/ui/InlineNotice";
import AreaChart from "@/components/ui/charts/AreaChart";
import BarChart from "@/components/ui/charts/BarChart";
import NodeTable from "@/components/publisher/NodeTable";
import PayoutSettings from "@/components/publisher/PayoutSettings";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import { setNodeActive } from "@/app/publisher/actions";
import { publisherEarnings, publisherKpi, type PublisherNode } from "@/lib/data";
import { compactTokens, pct, usd } from "@/lib/format";
import styles from "@/app/publisher/publisher.module.css";

const labels = publisherEarnings.map((entry) => entry.label);
const tokenSeries = publisherEarnings.map((entry) => entry.tokens);

const totalUsd = publisherEarnings.reduce((sum, entry) => sum + entry.usd, 0);
const totalTokens = publisherEarnings.reduce((sum, entry) => sum + entry.tokens, 0);
const peakUsd = Math.max(...publisherEarnings.map((entry) => entry.usd));

const ROUTING_FLOOR = 99;

const lastDay = publisherEarnings[publisherEarnings.length - 1];
const priorDay = publisherEarnings[publisherEarnings.length - 2];
const volumeDeltaPct = ((lastDay.tokens - priorDay.tokens) / priorDay.tokens) * 100;

export default function PublisherView({
  nodes,
  balance,
  edgeBadge,
  user,
  openTicketsCount,
}: {
  nodes: PublisherNode[];
  balance: number;
  edgeBadge: EdgeBadge;
  user?: ConsoleShellUser | null;
  openTicketsCount?: number;
}) {
  const [notice, setNotice] = useState<"withdraw" | null>(null);

  const totalNodes = nodes.length;
  const activeCount = nodes.filter((node) => node.active).length;
  const pausedCount = Math.max(0, totalNodes - activeCount);
  const allHealthy = totalNodes > 0 && pausedCount === 0;

  return (
    <ConsoleShell
      active="/publisher"
      title="Publisher Console"
      eyebrow="Two-sided inference liquidity pool"
      balance={balance}
      edgeBadge={edgeBadge}
      user={user}
      openTicketsCount={openTicketsCount}
    >
      <p className={styles.lede}>
        Contribute unused API tiers or self-hosted GPU endpoints into the global pool and earn
        automated per-token USDC payouts.
      </p>

      {notice === "withdraw" ? (
        <InlineNotice tone="success" title="Withdrawal preview">
          {usd(publisherKpi.unclaimedUsd)} would be swept to the verified payout wallet on the
          next settlement window. No transaction is broadcast here.
        </InlineNotice>
      ) : null}

      <section className={styles.kpiStrip} aria-label="Publisher pool summary">
        <article className={`silk-aurora-card ${styles.kpiCell} ${styles.kpiHero}`}>
          <SilkCanvas />
          <p className={styles.kpiLabel}>Unclaimed USDC payout</p>
          <p className={styles.kpiFigure}>{usd(publisherKpi.unclaimedUsd)}</p>
          <p className={styles.kpiDelta}>
            <span className={styles.deltaUp}>+{usd(lastDay.usd)}</span>
            <span>swept {lastDay.label}</span>
          </p>
          <button
            type="button"
            className={styles.kpiAction}
            onClick={() => setNotice(notice === "withdraw" ? null : "withdraw")}
          >
            Withdraw now
          </button>
        </article>

        <article className={`cg-card ${styles.kpiCell}`}>
          <p className={styles.kpiLabel}>30-day routed volume</p>
          <p className={styles.kpiFigure}>{compactTokens(publisherKpi.routed30d)}</p>
          <p className={styles.kpiDelta}>
            <span className={styles.deltaDown}>
              {volumeDeltaPct < 0 ? "▼" : "▲"} {pct(Math.abs(volumeDeltaPct), 1)}
            </span>
            <span>tokens day over day</span>
          </p>
        </article>

        <article className={`cg-card ${styles.kpiCell}`}>
          <p className={styles.kpiLabel}>Active nodes online</p>
          <p className={styles.kpiFigure} aria-live="polite">
            {activeCount}
            <span className={styles.kpiUnit}>/ {totalNodes}</span>
          </p>
          <p className={styles.kpiDelta}>
            {allHealthy ? (
              <span className={styles.deltaUp}>All nodes routing</span>
            ) : (
              <>
                <span className={styles.deltaTag}>{pausedCount} paused</span>
                <span>traffic rerouted</span>
              </>
            )}
          </p>
        </article>

        <article className={`cg-card ${styles.kpiCell}`}>
          <p className={styles.kpiLabel}>Pool health score</p>
          <p className={styles.kpiFigure}>
            {publisherKpi.healthScore.toFixed(1)}
            <span className={styles.kpiUnit}>/ 100</span>
          </p>
          <p className={styles.kpiDelta}>
            <span className={styles.deltaUp}>
              +{(publisherKpi.healthScore - ROUTING_FLOOR).toFixed(1)}
            </span>
            <span>above the {ROUTING_FLOOR.toFixed(1)} routing floor</span>
          </p>
        </article>
      </section>

      <div className={styles.splitPanel}>
        <section className={styles.earningsPanel} aria-labelledby="earnings-heading">
          <div className={styles.chartHead}>
            <div>
              <h2 className={styles.cardTitle} id="earnings-heading">
                Daily USDC earnings and routed tokens
              </h2>
              <p className={styles.cardSub}>
                Daily earnings, 13 to 26 November 2026. Settled on the daily sweep.
              </p>
            </div>
            <div className={styles.chartTotals}>
              <span className={styles.totalValue}>{usd(totalUsd)}</span>
              <span className={styles.totalLabel}>14-day settled</span>
            </div>
          </div>

          <BarChart
            bars={publisherEarnings.map((entry) => ({ label: entry.label, value: entry.usd }))}
            ariaLabel="Daily USDC earnings settled over the last 14 days"
            caption="Daily USDC earnings settled over the last 14 days."
            height={220}
            formatValue={(value) => usd(value)}
          />

          <div className={styles.chartFoot}>
            <span className={styles.footLabel}>
              Peak day {usd(peakUsd)} · {labels[labels.length - 1]}
            </span>
            <span className={styles.footLabel}>
              {compactTokens(totalTokens)} tokens routed in 14 days
            </span>
          </div>

          <div className={styles.tokenSeries}>
            <p className={styles.seriesLabel}>Routed tokens per day</p>
            <AreaChart
              series={[{ name: "Tokens routed", points: tokenSeries }]}
              labels={labels}
              height={132}
              ariaLabel="Tokens routed per day over the last 14 days"
              formatValue={(value) => compactTokens(value)}
              showLegend={false}
            />
          </div>
        </section>

        <PayoutSettings
          initialWallet={publisherKpi.payoutWallet}
          initialCadence={publisherKpi.cadence}
          initialFloorPct={publisherKpi.floorPct}
        />
      </div>

      <NodeTable nodes={nodes} action={setNodeActive} />
    </ConsoleShell>
  );
}
