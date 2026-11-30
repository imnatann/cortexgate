"use client";

import { useMemo, useState } from "react";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import Sparkline from "@/components/ui/charts/Sparkline";
import SelectMenu, { type SelectOption } from "@/components/ui/SelectMenu";
import type { Provider } from "@/lib/data";
import { ms, pct } from "@/lib/format";
import styles from "@/app/status/status.module.css";

type StatusFilter = "all" | "operational" | "degraded";
type SortOrder = "servers" | "ttft" | "failover" | "name";

const SORT_OPTIONS: SelectOption[] = [
  { value: "servers", label: "Most Servers" },
  { value: "ttft", label: "Fastest TTFT" },
  { value: "failover", label: "Lowest Failover" },
  { value: "name", label: "Name (A → Z)" },
];

export default function UpstreamPoolSection({ providers }: { providers: Provider[] }) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOrder>("servers");

  const maxServers = useMemo(
    () => Math.max(1, ...providers.map((p) => p.poolNodes)),
    [providers],
  );

  const degradedCount = useMemo(
    () => providers.filter((p) => p.status === "degraded").length,
    [providers],
  );

  const visibleProviders = useMemo(() => {
    const filtered =
      statusFilter === "all"
        ? providers
        : providers.filter((p) => p.status === statusFilter);

    return [...filtered].sort((a, b) => {
      if (sortBy === "servers") return b.poolNodes - a.poolNodes;
      if (sortBy === "ttft") return a.medianTtftMs - b.medianTtftMs;
      if (sortBy === "failover") return a.failoverRatePct - b.failoverRatePct;
      return a.name.localeCompare(b.name);
    });
  }, [providers, sortBy, statusFilter]);

  return (
    <div>
      <div className={styles.uptimeTopBar}>
        <div className={styles.filterGroup} role="group" aria-label="Filter providers by status">
          <button
            type="button"
            className={styles.filterBtn}
            data-active={statusFilter === "all" ? "true" : undefined}
            onClick={() => setStatusFilter("all")}
          >
            All ({providers.length})
          </button>
          <button
            type="button"
            className={styles.filterBtn}
            data-active={statusFilter === "operational" ? "true" : undefined}
            onClick={() => setStatusFilter("operational")}
          >
            Operational ({providers.length - degradedCount})
          </button>
          <button
            type="button"
            className={styles.filterBtn}
            data-active={statusFilter === "degraded" ? "true" : undefined}
            onClick={() => setStatusFilter("degraded")}
          >
            Degraded ({degradedCount})
          </button>
        </div>

        <div className={styles.poolControls}>
          <SelectMenu
            ariaLabel="Sort upstream pools"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={(value) => setSortBy(value as SortOrder)}
            size="sm"
            align="end"
            minMenuWidth={180}
          />
        </div>
      </div>

      <div className={styles.providerGrid}>
        {visibleProviders.map((provider) => {
          const sharePct = Math.max(8, Math.round((provider.poolNodes / maxServers) * 100));
          const isDegraded = provider.status === "degraded";

          return (
            <article className={styles.providerCard} key={provider.id}>
              <div className={styles.providerCardTop}>
                <div className={styles.providerBrandWrap}>
                  <span className={styles.providerLogoBox}>
                    <ProviderIcon provider={provider.id} size={20} />
                  </span>
                  <div>
                    <h3 className={styles.providerName}>{provider.name}</h3>
                    <div className={styles.providerServersMeta}>
                      {provider.poolNodes.toLocaleString("en-US")} servers
                    </div>
                  </div>
                </div>

                <span className={styles.statusPill} data-state={provider.status}>
                  <span className={styles.statusPillDot} aria-hidden="true" />
                  <span>{provider.status}</span>
                </span>
              </div>

              <div className={styles.capacityTrack} aria-hidden="true">
                <div
                  className={styles.capacityFill}
                  data-state={provider.status}
                  style={{ width: `${sharePct}%` }}
                />
              </div>

              <div className={styles.providerSparkWrap}>
                <Sparkline
                  points={provider.spark}
                  ariaLabel={`${provider.name} median TTFT, last 12 samples`}
                  height={40}
                />
              </div>

              <dl className={styles.providerStatsGrid}>
                <div>
                  <dt className={styles.providerStatLabel}>Median TTFT</dt>
                  <dd className={styles.providerStatVal}>{ms(provider.medianTtftMs)}</dd>
                </div>
                <div>
                  <dt className={styles.providerStatLabel}>Failover Rate</dt>
                  <dd
                    className={
                      isDegraded
                        ? `${styles.providerStatVal} ${styles.providerStatWarn}`
                        : styles.providerStatVal
                    }
                  >
                    {pct(provider.failoverRatePct, 2)}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>

      <p className={styles.gridNote}>
        Failover is the share of requests rerouted to a second machine after a rate limit or timeout.
        Degraded fleets keep serving while the edge shifts traffic weight automatically.
      </p>
    </div>
  );
}
