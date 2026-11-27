"use client";

import { Fragment, useId, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { compactTokens } from "@/lib/format";
import styles from "./charts.module.css";

export interface BarDatum {
  label: string;
  value: number;
}

interface BarChartProps {
  bars: BarDatum[];
  ariaLabel: string;
  caption?: string;
  height?: number;
  formatValue?: (value: number) => string;
}

const WIDTH = 720;
const PAD_L = 6;
const PAD_R = 6;
const PAD_T = 16;
const PAD_B = 26;

export default function BarChart({
  bars,
  ariaLabel,
  caption,
  height = 200,
  formatValue,
}: BarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();

  const clean = bars.filter((bar) => Number.isFinite(bar.value));
  const max = clean.reduce((peak, bar) => (bar.value > peak ? bar.value : peak), 0);
  const format =
    formatValue ??
    ((value: number) =>
      max >= 10000 ? compactTokens(value) : max >= 100 ? String(Math.round(value)) : value.toFixed(1));

  if (clean.length === 0 || max <= 0) {
    return (
      <div className={styles.empty} style={{ height }} role="img" aria-label={ariaLabel}>
        <span aria-hidden="true">No data for this range</span>
        <span className={styles.visuallyHidden}>{ariaLabel}</span>
      </div>
    );
  }

  const plotW = WIDTH - PAD_L - PAD_R;
  const plotH = height - PAD_T - PAD_B;
  const slot = plotW / clean.length;
  const barW = Math.max(3, slot * 0.56);
  const stride = Math.max(1, Math.ceil(clean.length / 8));

  const xAt = (index: number) => PAD_L + slot * index + slot / 2;
  const maxIndex = clean.reduce((best, bar, index) => (bar.value > clean[best].value ? index : best), 0);

  // One pointer handler on the svg replaces a transparent hit rect per bar.
  const indexAt = (event: ReactPointerEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return Math.min(clean.length - 1, Math.max(0, Math.floor((x - PAD_L) / slot)));
  };

  return (
    <div className={styles.chart}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${WIDTH} ${height}`}
        style={{ height }}
        role="img"
        aria-labelledby={titleId}
        tabIndex={0}
        onPointerMove={(event) => {
          const index = indexAt(event);
          if (index !== null) setActive(index);
        }}
        onPointerDown={(event) => {
          const index = indexAt(event);
          if (index !== null) setActive(index);
        }}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const step = event.key === "ArrowLeft" ? -1 : 1;
            setActive((current) => {
              const base = current ?? clean.length - 1;
              return Math.min(clean.length - 1, Math.max(0, base + step));
            });
          } else if (event.key === "Escape") {
            setActive(null);
          }
        }}
      >
        <title id={titleId}>{ariaLabel}</title>

        {clean.map((bar, index) => {
          const barHeight = Math.max(1, (bar.value / max) * plotH);
          const y = PAD_T + plotH - barHeight;
          const isActive = active === index;
          const highlight = isActive || index === maxIndex;
          return (
            <Fragment key={`${bar.label}-${index}`}>
              <rect
                className={styles.barTrack}
                x={xAt(index) - barW / 2}
                y={PAD_T}
                width={barW}
                height={plotH}
              />
              <rect
                className={highlight ? `${styles.bar} ${styles.barActive}` : styles.bar}
                x={xAt(index) - barW / 2}
                y={y}
                width={barW}
                height={barHeight}
              />
              {index % stride === 0 || index === clean.length - 1 ? (
                <text
                  className={`${styles.barLabel} ${styles.axisTextCenter}`}
                  x={xAt(index)}
                  y={height - 8}
                >
                  {bar.label}
                </text>
              ) : null}
            </Fragment>
          );
        })}

        <line
          className={styles.baseline}
          x1={PAD_L}
          x2={WIDTH - PAD_R}
          y1={PAD_T + plotH}
          y2={PAD_T + plotH}
        />
      </svg>

      {active !== null && clean[active] ? (
        <div
          className={styles.readout}
          style={{
            left: `${(xAt(active) / WIDTH) * 100}%`,
            transform: `translateX(${active > clean.length * 0.7 ? "-100%" : "-50%"})`,
          }}
        >
          <span className={styles.readoutLabel}>{clean[active].label}</span>
          <span className={styles.readoutRow}>
            <span className={styles.readoutName}>Value</span>
            <strong>{format(clean[active].value)}</strong>
          </span>
        </div>
      ) : null}

      <div className={styles.visuallyHidden}>
        <table className={styles.barTable}>
          <caption>{caption ?? ariaLabel}</caption>
          <thead>
            <tr>
              <td />
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {clean.map((bar, index) => (
              <tr key={`row-${bar.label}-${index}`}>
                <th scope="row">{bar.label}</th>
                <td>{format(bar.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
