import type { CSSProperties } from "react";
import { usd } from "@/lib/format";

interface SpendBarProps {
  value: number;
  cap: number;
  label?: string;
  className?: string;
}

const TRACK: CSSProperties = {
  position: "relative",
  width: "100%",
  height: "6px",
  borderRadius: "var(--radius-pill)",
  background: "color-mix(in srgb, var(--fg) 9%, transparent)",
  overflow: "hidden",
};

const FILL: CSSProperties = {
  display: "block",
  height: "100%",
  borderRadius: "var(--radius-pill)",
  transition: "width 160ms ease",
};

const HEAD: CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: "12px",
  minWidth: 0,
};

const LABEL: CSSProperties = {
  fontFamily: "var(--font-sans), system-ui, sans-serif",
  fontSize: "12px",
  fontWeight: 500,
  letterSpacing: "0.05em",
  textTransform: "uppercase",
  color: "var(--fg-muted)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const AMOUNT: CSSProperties = {
  marginLeft: "auto",
  fontFamily: "var(--font-mono), ui-monospace, monospace",
  fontSize: "12px",
  letterSpacing: "0.01em",
  fontVariantNumeric: "tabular-nums",
  color: "var(--fg-secondary)",
  whiteSpace: "nowrap",
};

/** Spend against a hard cap. Accent under 80%, warn 80 to 95%, danger above. */
export function SpendBar({ value, cap, label, className }: SpendBarProps) {
  const safeCap = Number.isFinite(cap) && cap > 0 ? cap : 0;
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const ratio = safeCap > 0 ? safeValue / safeCap : 0;
  const pct = Math.min(100, Math.max(0, ratio * 100));

  const fillColor =
    ratio > 0.95
      ? "var(--danger-fg)"
      : ratio >= 0.8
        ? "var(--warn-fg)"
        : "var(--accent-blue, var(--status-info-ink))";

  const labelId = label
    ? `spend-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
    : undefined;

  const amountText = `${usd(safeValue)} / ${usd(safeCap)}`;
  const ariaMax = safeCap > 0 ? safeCap : Math.max(safeValue, 1);
  const ariaText =
    safeCap > 0
      ? `${usd(safeValue)} of ${usd(safeCap)}, ${Math.round(ratio * 100)} percent of cap`
      : `${usd(safeValue)} spent, no cap set`;

  return (
    <div
      className={className}
      style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={ariaMax}
      aria-valuenow={Math.min(safeValue, ariaMax)}
      aria-valuetext={ariaText}
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : "Spend against cap"}
    >
      <div style={HEAD}>
        {label ? (
          <span style={LABEL} id={labelId}>
            {label}
          </span>
        ) : null}
        <span style={AMOUNT}>{amountText}</span>
      </div>
      <span style={TRACK}>
        <span style={{ ...FILL, width: `${pct}%`, background: fillColor }} />
      </span>
    </div>
  );
}

export default SpendBar;
