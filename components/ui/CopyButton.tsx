"use client";

import { useToast } from "@/components/ui/ToastProvider";

import { useEffect, useRef, useState } from "react";
import { classNames } from "@/lib/format";

interface CopyButtonProps {
  value: string;
  label?: string;
  variant?: "outline" | "ghost";
  className?: string;
}

async function writeClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied or insecure context, fall through to the legacy path.
    }
  }
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

export default function CopyButton({
  value,
  label = "Copy",
  variant = "outline",
  className,
}: CopyButtonProps) {
  const { pushToast } = useToast();
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  async function handleClick() {
    const ok = await writeClipboard(value);
    setStatus(ok ? "copied" : "failed");
    pushToast(ok ? `${label}: copied to clipboard` : "Copy failed. Copy manually.", ok ? "success" : "warn");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("idle"), 1600);
  }

  return (
    <span className={classNames("cg-copy", className)} data-variant={variant}>
      <style>{`
.cg-copy { display: inline-flex; }
.cg-copy__btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--fg-secondary);
  font-family: var(--font-sans), system-ui, sans-serif;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-copy[data-variant="ghost"] .cg-copy__btn {
  border-color: transparent;
  background: transparent;
}
.cg-copy__btn:hover {
  color: var(--fg);
  background: var(--surface-hover);
  border-color: var(--border-strong);
}
.cg-copy__btn:active { background: var(--surface-sunken); }
.cg-copy__btn:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.cg-copy__btn[data-status="copied"] {
  color: var(--success-fg);
  border-color: var(--success-fg);
  background: var(--success-bg);
}
.cg-copy__btn[data-status="failed"] {
  color: var(--danger-fg);
  border-color: var(--danger-fg);
  background: var(--danger-bg);
}
.cg-copy__icon { display: inline-flex; flex: 0 0 auto; }
.cg-copy__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (prefers-reduced-motion: reduce) {
  .cg-copy__btn { transition: none; }
}
`}</style>
      <button
        type="button"
        className="cg-copy__btn"
        onClick={handleClick}
        data-status={status}
        aria-label={
          status === "copied" ? `${label}: copied` : status === "failed" ? `${label}: copy failed` : label
        }
      >
        <span className="cg-copy__icon" aria-hidden="true">
          {status === "copied" ? (
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3 8.5 6.2 11.7 13 4.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <rect x="5.5" y="5.5" width="8" height="8" rx="1.6" />
              <path d="M10.5 5.5v-1a1.6 1.6 0 0 0-1.6-1.6H4.1A1.6 1.6 0 0 0 2.5 4.5v4.8a1.6 1.6 0 0 0 1.6 1.6h1" strokeLinecap="round" />
            </svg>
          )}
        </span>
        <span aria-hidden="true">
          {status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : label}
        </span>
      </button>
      <span className="cg-copy__sr" role="status" aria-live="polite">
        {status === "copied"
          ? "Copied to clipboard"
          : status === "failed"
            ? "Copy failed. Select the text and copy manually."
            : ""}
      </span>
    </span>
  );
}
