"use client";

import { useState, type KeyboardEvent } from "react";
import type { Pop, StatusRegion } from "@/lib/data";
import { ms, pct } from "@/lib/format";
import styles from "@/app/status/status.module.css";

interface Readout {
  pop: string;
  day: number;
}

const BARS_PER_MONTH = 30;

function dayLabel(day: number): string {
  const daysAgo = 90 - day;
  if (daysAgo === 1) return "yesterday";
  if (daysAgo === 0) return "today";
  return `${daysAgo} days ago`;
}

export default function UptimeGrid({ pops, regions }: { pops: Pop[]; regions: StatusRegion[] }) {
  const [readout, setReadout] = useState<Readout | null>(null);
  const barsByPop: Record<string, number[]> = Object.fromEntries(
    pops.map((pop) => [pop.code, pop.uptime90]),
  );

  function handleKey(event: KeyboardEvent<HTMLDivElement>, pop: string, current: number) {
    let next = current;
    if (event.key === "ArrowRight") next = Math.min(89, current + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 89;
    else return;
    event.preventDefault();
    setReadout({ pop, day: next });
  }

  return (
    <div className={styles.uptimeGrid}>
      <div className={styles.uptimeHead} aria-hidden="true">
        <span>PoP</span>
        <span className={styles.uptimeHeadRange}>Last 90 days</span>
        <span className={styles.uptimeHeadPct}>Uptime</span>
      </div>

      {regions.map((region) => {
        const bars = barsByPop[region.pop] ?? [];
        const cleanDays = bars.filter((value) => value >= 0.999).length;
        const isActive = readout !== null && readout.pop === region.pop;
        const active = isActive && readout ? readout.day : bars.length - 1;
        const activeValue = bars[active] ?? 1;

        return (
          <div className={styles.uptimeRow} key={region.pop}>
            <div className={styles.uptimeLabel}>
              <span className={styles.uptimePop}>{region.pop}</span>
              <span className={styles.uptimeCity}>{region.city}</span>
              <span className={`mono ${styles.uptimeP99}`}>{ms(region.p99Ms)} p99</span>
            </div>

            <div
              className={styles.uptimeStripWrap}
              role="group"
              tabIndex={0}
              aria-label={`${region.pop} uptime, ${bars.length} days. Use arrow keys to read a day.`}
              onKeyDown={(event) => handleKey(event, region.pop, active)}
              onFocus={() => setReadout({ pop: region.pop, day: active })}
              onBlur={() => setReadout(null)}
              onMouseLeave={() => setReadout(null)}
            >
              <div className={styles.uptimeStrip}>
                {Array.from({ length: Math.ceil(bars.length / BARS_PER_MONTH) }, (_, month) => (
                  <div
                    key={`${region.pop}-month-${month}`}
                    data-month={month + 1}
                    style={{ display: "contents" }}
                  >
                    {bars
                      .slice(month * BARS_PER_MONTH, (month + 1) * BARS_PER_MONTH)
                      .map((value, offset) => {
                        const index = month * BARS_PER_MONTH + offset;
                        return (
                          <span
                            key={`${region.pop}-${index}`}
                            className={styles.uptimeBar}
                            data-down={value < 0.999 ? "true" : undefined}
                            data-active={isActive && index === active ? "true" : undefined}
                            onMouseEnter={() => setReadout({ pop: region.pop, day: index })}
                          />
                        );
                      })}
                  </div>
                ))}
              </div>
              <p className={styles.uptimeReadout} aria-live="polite">
                {isActive
                  ? `${region.pop} day ${active + 1}, ${dayLabel(active)}: ${pct(activeValue * 100, 3)} uptime`
                  : `${cleanDays} of ${bars.length} days at or above 99.9%`}
              </p>
            </div>

            <div className={styles.uptimePct}>
              <span className="mono">{pct(region.uptimePct, 3)}</span>
              <span className={styles.uptimeNodes}>{region.poolNodes} machines</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
