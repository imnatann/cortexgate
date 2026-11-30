import type { CSSProperties } from "react";

export type StatusTone = "success" | "info" | "warn" | "danger" | "neutral";

interface StatusChipProps {
  tone: StatusTone;
  label: string;
  dot?: boolean;
  className?: string;
}

interface ToneStyle {
  background: string;
  color: string;
  border: string;
}

const TONES: Record<StatusTone, ToneStyle> = {
  success: {
    background: "var(--status-ok-bg)",
    color: "var(--status-ok-ink)",
    border: "var(--status-ok-border)",
  },
  info: {
    background: "var(--status-info-bg)",
    color: "var(--status-info-ink)",
    border: "var(--status-info-border)",
  },
  warn: {
    background: "var(--status-warn-bg)",
    color: "var(--status-warn-ink)",
    border: "var(--status-warn-border)",
  },
  danger: {
    background: "var(--status-err-bg)",
    color: "var(--status-err-ink)",
    border: "var(--status-err-border)",
  },
  neutral: {
    background: "var(--bg-recessed)",
    color: "var(--ink-secondary)",
    border: "var(--status-neutral-border)",
  },
};

const BASE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  minHeight: "18px",
  padding: "2px 8px",
  borderWidth: "1px",
  borderStyle: "solid",
  borderRadius: "var(--radius-tag)",
  fontFamily: "var(--font-code), ui-monospace, monospace",
  fontSize: "11px",
  fontWeight: 500,
  lineHeight: "14px",
  letterSpacing: "0.02em",
  whiteSpace: "nowrap",
  verticalAlign: "middle",
};

const DOT: CSSProperties = {
  flex: "0 0 auto",
  width: "6px",
  height: "6px",
  borderRadius: "var(--radius-pill)",
  background: "currentColor",
};

/** Semantic status label. Tinted surface plus matching ink, optional 6px dot. */
export function StatusChip({ tone, label, dot = false, className }: StatusChipProps) {
  const palette = TONES[tone];
  return (
    <span
      className={className}
      style={{
        ...BASE,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
      }}
    >
      {dot ? <span aria-hidden="true" style={DOT} /> : null}
      {label}
    </span>
  );
}

export default StatusChip;
