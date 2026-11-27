"use client";

import { useId, useMemo, useState } from "react";
import { compactTokens } from "@/lib/format";
import styles from "./charts.module.css";

export interface AreaSeries {
  name: string;
  points: number[];
  dashed?: boolean;
}

interface AreaChartProps {
  series: AreaSeries[];
  labels: string[];
  height?: number;
  ariaLabel?: string;
  formatValue?: (value: number) => string;
  showLegend?: boolean;
}

const WIDTH = 720;
const PAD_L = 46;
const PAD_R = 10;
const PAD_T = 14;
const PAD_B = 24;

export default function AreaChart({
  series,
  labels,
  height = 260,
  ariaLabel = "Time series chart",
  formatValue,
  showLegend = true,
}: AreaChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const descId = useId();
  const gradientPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const usable = series.filter(
    (entry) => entry.points.length > 0 && entry.points.some((value) => Number.isFinite(value)),
  );
  const count = Math.max(labels.length, ...usable.map((entry) => entry.points.length), 0);

  const max = useMemo(() => {
    let peak = 0;
    for (const entry of usable) {
      for (const value of entry.points) {
        if (Number.isFinite(value) && value > peak) peak = value;
      }
    }
    return peak;
  }, [usable]);

  const format =
    formatValue ??
    ((value: number) =>
      max >= 10000 ? compactTokens(value) : max >= 100 ? String(Math.round(value)) : value.toFixed(1));

  if (count === 0 || max <= 0) {
    return (
      <div className={styles.empty} style={{ height }} role="img" aria-label={ariaLabel}>
        <span aria-hidden="true">No data for this range</span>
        <span className={styles.visuallyHidden}>{ariaLabel}</span>
      </div>
    );
  }

  const plotW = WIDTH - PAD_L - PAD_R;
  const plotH = height - PAD_T - PAD_B;
  const xAt = (index: number) =>
    count === 1 ? PAD_L + plotW / 2 : PAD_L + (index / (count - 1)) * plotW;
  const yAt = (value: number) => PAD_T + plotH - (Math.max(0, value) / max) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
    value: max * fraction,
    y: PAD_T + plotH - fraction * plotH,
  }));

  const labelStride = Math.max(1, Math.ceil(count / 6));

  const paths = usable.map((entry) => {
    const points = entry.points.slice(0, count);
    const line = points
      .map((value, index) => {
        const safe = Number.isFinite(value) ? value : 0;
        return `${index === 0 ? "M" : "L"}${xAt(index).toFixed(2)} ${yAt(safe).toFixed(2)}`;
      })
      .join(" ");
    const area = `${line} L${xAt(points.length - 1).toFixed(2)} ${PAD_T + plotH} L${xAt(0).toFixed(2)} ${PAD_T + plotH} Z`;
    return { ...entry, line, area };
  });

  const readoutIndex = active;
  const readoutRows =
    readoutIndex === null
      ? []
      : usable.map((entry) => ({
          name: entry.name,
          value: entry.points[readoutIndex] ?? 0,
        }));

  function indexFromClientX(clientX: number, rect: DOMRect) {
    if (rect.width === 0) return 0;
    const svgX = ((clientX - rect.left) / rect.width) * WIDTH;
    const fraction = (svgX - PAD_L) / plotW;
    const index = Math.round(fraction * (count - 1));
    return Math.min(count - 1, Math.max(0, index));
  }

  const summary = usable
    .map((entry) => {
      const values = entry.points.filter((value) => Number.isFinite(value));
      const peak = Math.max(...values);
      const lastValue = values[values.length - 1] ?? 0;
      return `${entry.name}: peak ${format(peak)}, latest ${format(lastValue)}`;
    })
    .join(". ");

  return (
    <div className={styles.chart}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${WIDTH} ${height}`}
        style={{ height }}
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
        tabIndex={0}
        onPointerMove={(event) =>
          setActive(indexFromClientX(event.clientX, event.currentTarget.getBoundingClientRect()))
        }
        onPointerLeave={() => setActive(null)}
        onPointerDown={(event) =>
          setActive(indexFromClientX(event.clientX, event.currentTarget.getBoundingClientRect()))
        }
        onFocus={() => setActive((current) => current ?? count - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const step = event.key === "ArrowLeft" ? -1 : 1;
            setActive((current) => {
              const base = current ?? count - 1;
              return Math.min(count - 1, Math.max(0, base + step));
            });
          } else if (event.key === "Home") {
            event.preventDefault();
            setActive(0);
          } else if (event.key === "End") {
            event.preventDefault();
            setActive(count - 1);
          } else if (event.key === "Escape") {
            setActive(null);
          }
        }}
      >
        <title id={titleId}>{ariaLabel}</title>
        <desc id={descId}>{summary}</desc>

        <defs>
          {paths.map((entry, index) =>
            entry.dashed ? null : (
              <linearGradient
                key={`${gradientPrefix}-area-${index}`}
                id={`${gradientPrefix}-area-${index}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="var(--chart-area-top)" />
                <stop offset="100%" stopColor="var(--chart-area-bottom)" />
              </linearGradient>
            ),
          )}
        </defs>

        <g className={styles.grid}>
          {ticks.map((tick) => (
            <line key={tick.y} x1={PAD_L} x2={WIDTH - PAD_R} y1={tick.y} y2={tick.y} />
          ))}
        </g>

        <line
          className={styles.baseline}
          x1={PAD_L}
          x2={WIDTH - PAD_R}
          y1={PAD_T + plotH}
          y2={PAD_T + plotH}
        />

        {ticks.map((tick) => (
          <text
            key={`label-${tick.y}`}
            className={`${styles.axisText} ${styles.axisTextRight}`}
            x={PAD_L - 8}
            y={tick.y + 3}
          >
            {format(tick.value)}
          </text>
        ))}

        {labels.slice(0, count).map((label, index) =>
          index % labelStride === 0 || index === count - 1 ? (
            <text
              key={`${label}-${index}`}
              className={`${styles.axisText} ${styles.axisTextCenter}`}
              x={xAt(index)}
              y={height - 6}
            >
              {label}
            </text>
          ) : null,
        )}

        {paths.map((entry, index) => (
          <g key={entry.name}>
            {entry.dashed ? null : (
              <path
                className={styles.area}
                d={entry.area}
                fill={`url(#${gradientPrefix}-area-${index})`}
              />
            )}
            <path
              className={entry.dashed ? `${styles.line} ${styles.lineMuted}` : styles.line}
              d={entry.line}
            />
          </g>
        ))}

        {readoutIndex !== null ? (
          <g>
            <line
              className={styles.hoverRule}
              x1={xAt(readoutIndex)}
              x2={xAt(readoutIndex)}
              y1={PAD_T}
              y2={PAD_T + plotH}
            />
            {paths.map((entry) => {
              const value = entry.points[readoutIndex];
              return (
                <path
                  key={`dot-${entry.name}`}
                  className={
                    entry.dashed ? `${styles.hoverDot} ${styles.hoverDotMuted}` : styles.hoverDot
                  }
                  d={`M${xAt(readoutIndex).toFixed(2)} ${yAt(Number.isFinite(value) ? value : 0).toFixed(2)} l0 0`}
                  strokeWidth={6}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </g>
        ) : null}
      </svg>

      {readoutIndex !== null ? (
        <div
          className={styles.readout}
          style={{
            left: `${(xAt(readoutIndex) / WIDTH) * 100}%`,
            transform: `translateX(${readoutIndex > count * 0.7 ? "-100%" : "-50%"})`,
          }}
        >
          <span className={styles.readoutLabel}>{labels[readoutIndex] ?? "Point"}</span>
          {readoutRows.map((row) => (
            <span key={row.name} className={styles.readoutRow}>
              <span className={styles.readoutName}>{row.name}</span>
              <strong>{format(row.value)}</strong>
            </span>
          ))}
        </div>
      ) : null}

      <p className={styles.visuallyHidden} aria-live="polite">
        {readoutIndex !== null
          ? `${labels[readoutIndex] ?? "Point"}: ${readoutRows
              .map((row) => `${row.name} ${format(row.value)}`)
              .join(", ")}`
          : ""}
      </p>

      {showLegend && usable.length > 1 ? (
        <div className={styles.legend}>
          {usable.map((entry) => (
            <span key={entry.name} className={styles.legendItem}>
              <span
                className={entry.dashed ? `${styles.swatch} ${styles.swatchMuted}` : styles.swatch}
                aria-hidden="true"
              />
              {entry.name}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
