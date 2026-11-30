"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import type { Pop, StatusRegion } from "@/lib/data";
import { ms, pct } from "@/lib/format";
import {
  POP_DISPLAY_ORDER,
  POP_GEO_META,
  REGION_GROUPS,
  type PopRegionGroup,
} from "@/lib/statusMetadata";
import styles from "@/app/status/status.module.css";

interface Readout {
  pop: string;
  day: number;
}

interface UptimeGridProps {
  pops: Pop[];
  regions: StatusRegion[];
  selectedPop: string;
  onJumpToPop: (code: string) => void;
}

function dayLabel(day: number): string {
  const daysAgo = 89 - day;
  if (daysAgo === 0) return "today";
  if (daysAgo === 1) return "yesterday";
  return `${daysAgo} days ago`;
}

export default function UptimeGrid({
  pops,
  regions,
  selectedPop,
  onJumpToPop,
}: UptimeGridProps) {
  const [regionFilter, setRegionFilter] = useState<"all" | PopRegionGroup>("all");
  const [readout, setReadout] = useState<Readout | null>(null);

  const cards = useMemo(() => {
    const popMap = new Map(pops.map((item) => [item.code, item]));
    const regionMap = new Map(regions.map((item) => [item.pop, item]));

    return POP_DISPLAY_ORDER.map((code) => {
      const pop = popMap.get(code);
      const reg = regionMap.get(code);
      const geo = POP_GEO_META[code];
      return {
        code,
        city: pop?.city ?? reg?.city ?? code,
        region: pop?.region ?? "global",
        group: geo?.group ?? "americas",
        p99Ms: reg?.p99Ms ?? pop?.p99Ms ?? 3.8,
        uptimePct: pop?.uptimePct ?? reg?.uptimePct ?? 99.998,
        poolNodes: reg?.poolNodes ?? 1500,
        bars: pop?.uptime90 ?? [],
      };
    });
  }, [pops, regions]);

  const filteredCards = useMemo(() => {
    if (regionFilter === "all") return cards;
    return cards.filter((card) => card.group === regionFilter);
  }, [cards, regionFilter]);

  const activeCard = readout ? cards.find((c) => c.code === readout.pop) : null;
  const activeDayValue =
    activeCard && readout ? activeCard.bars[readout.day] ?? 1 : null;

  function handleKey(event: KeyboardEvent<HTMLDivElement>, popCode: string, current: number) {
    let next = current;
    if (event.key === "ArrowRight") next = Math.min(89, current + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 89;
    else return;
    event.preventDefault();
    setReadout({ pop: popCode, day: next });
  }

  return (
    <div>
      <div className={styles.uptimeTopBar}>
        <div className={styles.filterGroup} role="group" aria-label="Filter PoPs by region">
          {REGION_GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              className={styles.filterBtn}
              data-active={regionFilter === group.id ? "true" : undefined}
              onClick={() => setRegionFilter(group.id)}
            >
              {group.label}
            </button>
          ))}
        </div>

        <div className={styles.slaLegend} aria-hidden="true">
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.swatchOk}`} />
            <span>≥ 99.9% SLA</span>
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.swatchDip}`} />
            <span>Minor failover dip</span>
          </span>
        </div>
      </div>

      {/* Interactive Day-Level SLA Inspector Banner */}
      <div className={styles.dayInspector} aria-live="polite">
        <span>
          {activeCard && readout && activeDayValue !== null
            ? `${activeCard.code} (${activeCard.city}) · Day ${readout.day + 1} of 90 (${dayLabel(readout.day)})`
            : "Hover or use arrow keys on any of the 90 daily bars below to inspect day-level SLA telemetry"}
        </span>
        {activeCard && readout && activeDayValue !== null ? (
          <span className={styles.dayInspectorValue}>{pct(activeDayValue * 100, 3)} uptime</span>
        ) : (
          <span className={styles.dayInspectorValue}>Click any PoP badge to highlight on map</span>
        )}
      </div>

      {/* 2-Column 90-Day Uptime Card Grid */}
      <div className={styles.uptimeCardsGrid}>
        {filteredCards.map((card) => {
          const cleanDays = card.bars.filter((v) => v >= 0.999).length;
          const isInspected = readout !== null && readout.pop === card.code;
          const activeIdx = isInspected && readout ? readout.day : Math.max(0, card.bars.length - 1);

          return (
            <article
              key={card.code}
              className={styles.uptimeCard}
              data-selected={card.code === selectedPop ? "true" : undefined}
            >
              <div className={styles.uptimeCardHead}>
                <div className={styles.uptimeCardIdentity}>
                  <button
                    type="button"
                    className={styles.popBadgeBtn}
                    onClick={() => onJumpToPop(card.code)}
                    title={`Select ${card.code} on topology map`}
                  >
                    {card.code}
                  </button>
                  <span className={styles.uptimeCity}>{card.city}</span>
                  <span className={styles.uptimeRegionTag}>{card.region}</span>
                </div>

                <div className={styles.uptimeCardMetrics}>
                  <div className={styles.uptimePctValue}>{pct(card.uptimePct, 3)}</div>
                  <div className={styles.uptimeNodesMeta}>
                    {ms(card.p99Ms)} p99 · {card.poolNodes.toLocaleString("en-US")} servers
                  </div>
                </div>
              </div>

              <div
                className={styles.uptimeStripWrap}
                role="group"
                tabIndex={0}
                aria-label={`${card.code} ${card.bars.length}-day uptime strip. Use arrow keys to read individual days.`}
                onKeyDown={(event) => handleKey(event, card.code, activeIdx)}
                onFocus={() => setReadout({ pop: card.code, day: activeIdx })}
                onBlur={() => setReadout(null)}
                onMouseLeave={() => setReadout(null)}
              >
                <div className={styles.uptimeStrip}>
                  {card.bars.map((val, index) => (
                    <span
                      key={`${card.code}-day-${index}`}
                      className={styles.uptimeBar}
                      data-down={val < 0.999 ? "true" : undefined}
                      data-active={isInspected && index === activeIdx ? "true" : undefined}
                      onMouseEnter={() => setReadout({ pop: card.code, day: index })}
                    />
                  ))}
                </div>
              </div>

              <div className={styles.uptimeCardFoot}>
                <span>90d ago</span>
                <span>
                  {cleanDays} of {card.bars.length} days ≥ 99.9%
                </span>
                <span>Today</span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
