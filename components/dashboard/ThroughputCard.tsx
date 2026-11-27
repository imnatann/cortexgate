"use client";

import { useState } from "react";
import AreaChart from "@/components/ui/charts/AreaChart";
import Tabs from "@/components/ui/Tabs";
import {
  dashboardKpi,
  hourlyLabels,
  latencySeries,
  revenueSeries,
  tokenSeries,
} from "@/lib/data";
import { compactTokens, ms, usd } from "@/lib/format";
import styles from "@/app/dashboard/dashboard.module.css";

type Metric = "tokens" | "spend" | "ttft";

const METRIC_TABS: { id: Metric; label: string }[] = [
  { id: "tokens", label: "Tokens" },
  { id: "spend", label: "Spend" },
  { id: "ttft", label: "TTFT" },
];

function sum(points: number[]): number {
  return points.reduce((total, value) => total + value, 0);
}

function extreme(points: number[], mode: "high" | "low"): { value: number; label: string } {
  let index = 0;
  for (let i = 1; i < points.length; i += 1) {
    const better = mode === "high" ? points[i] > points[index] : points[i] < points[index];
    if (better) index = i;
  }
  return { value: points[index] ?? 0, label: hourlyLabels[index] ?? "" };
}

function rollingAverage(points: number[], window = 4): number[] {
  return points.map((_, index) => {
    const start = Math.max(0, index - window + 1);
    const slice = points.slice(start, index + 1);
    return sum(slice) / slice.length;
  });
}

const TOKEN_PEAK = extreme(tokenSeries, "high");
const SPEND_PEAK = extreme(revenueSeries, "high");
const TTFT_LOW = extreme(latencySeries, "low");
const TTFT_HIGH = extreme(latencySeries, "high");

const VIEWS: Record<
  Metric,
  {
    seriesName: string;
    points: number[];
    format: (value: number) => string;
    ariaLabel: string;
    summary: string;
  }
> = {
  tokens: {
    seriesName: "Tokens routed",
    points: tokenSeries,
    format: compactTokens,
    ariaLabel: "Tokens routed per hour over the last 24 hours",
    summary: `${compactTokens(sum(tokenSeries))} tokens routed across 24 hours, peaking at ${compactTokens(
      TOKEN_PEAK.value,
    )} at ${TOKEN_PEAK.label}.`,
  },
  spend: {
    seriesName: "Spend",
    points: revenueSeries,
    format: (value: number) => usd(value),
    ariaLabel: "Spend in US dollars per hour over the last 24 hours",
    summary: `${usd(sum(revenueSeries))} settled at pool rates, peaking at ${usd(
      SPEND_PEAK.value,
    )} at ${SPEND_PEAK.label}.`,
  },
  ttft: {
    seriesName: "TTFT",
    points: latencySeries,
    format: (value: number) => ms(value),
    ariaLabel: "Time to first token per hour over the last 24 hours",
    summary: `${ms(sum(latencySeries) / latencySeries.length)} mean, ranging from ${ms(
      TTFT_LOW.value,
    )} at ${TTFT_LOW.label} to ${ms(TTFT_HIGH.value)} at ${TTFT_HIGH.label}.`,
  },
};

export default function ThroughputCard() {
  const [metric, setMetric] = useState<Metric>("tokens");

  return (
    <section className={`card ${styles.chartCard}`} aria-labelledby="throughput-title">
      <header className={styles.panelHead}>
        <div className={styles.panelHeadText}>
          <h2 className={styles.panelTitle} id="throughput-title">
            Throughput and cost burn
          </h2>
          <p className={styles.panelNote}>
            Hourly points for the last full day, priced at pool rates. Dashed line is the 4 hour
            rolling mean.
          </p>
        </div>
        <dl className={styles.chartStats}>
          <div className={styles.chartStat}>
            <dt className={styles.chartStatLabel}>Tokens</dt>
            <dd className={styles.chartStatValue}>{compactTokens(dashboardKpi.volume24h)}</dd>
          </div>
          <div className={styles.chartStat}>
            <dt className={styles.chartStatLabel}>Spend</dt>
            <dd className={styles.chartStatValue}>{usd(dashboardKpi.spend24hUsd)}</dd>
          </div>
          <div className={styles.chartStat}>
            <dt className={styles.chartStatLabel}>Saved vs list</dt>
            <dd className={styles.chartStatValue}>{usd(dashboardKpi.saved24hUsd)}</dd>
          </div>
        </dl>
      </header>

      <div className={styles.tabRow}>
        <Tabs
          items={METRIC_TABS}
          value={metric}
          onChange={(id) => {
            if (id === "tokens" || id === "spend" || id === "ttft") setMetric(id);
          }}
          ariaLabel="Throughput metric"
          size="sm"
        />
        <span className={styles.tabRowMeta}>Last 24 hours</span>
      </div>

      {METRIC_TABS.map((tab) => {
        const view = VIEWS[tab.id];
        return (
          <div
            key={tab.id}
            className={styles.chartPanel}
            role="tabpanel"
            id={`panel-${tab.id}`}
            aria-labelledby={`tab-${tab.id}`}
            hidden={tab.id !== metric}
          >
            <AreaChart
              series={[
                { name: view.seriesName, points: view.points },
                { name: "4h rolling mean", points: rollingAverage(view.points), dashed: true },
              ]}
              labels={hourlyLabels}
              height={248}
              ariaLabel={view.ariaLabel}
              formatValue={view.format}
            />
            <p className={styles.chartSummary}>{view.summary}</p>
          </div>
        );
      })}
    </section>
  );
}
