"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { classNames } from "@/lib/format";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  width?: number;
  children: ReactNode;
  className?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Right slide-over: backdrop scrim, focus trap, Escape, scroll lock, focus return. */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  footer,
  width = 480,
  children,
  className,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const subtitleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;

    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (node) => node.offsetParent !== null || node === document.activeElement,
      );
      if (nodes.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      if (!event.shiftKey && document.activeElement === lastNode) {
        event.preventDefault();
        firstNode.focus();
      } else if (event.shiftKey && document.activeElement === firstNode) {
        event.preventDefault();
        lastNode.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      restoreRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className={classNames("cg-drawer", className)}>
      <style>{`
.cg-drawer {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  justify-content: flex-end;
}
.cg-drawer__backdrop {
  position: fixed;
  inset: 0;
  border: 0;
  padding: 0;
  background: var(--overlay-scrim);
  backdrop-filter: blur(var(--overlay-blur));
  -webkit-backdrop-filter: blur(var(--overlay-blur));
  cursor: default;
}
.cg-drawer__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  max-height: 100dvh;
  border-left: 1px solid var(--border-default);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-pop);
}
.cg-drawer__panel:focus { outline: none; }
.cg-drawer__head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border-default);
}
.cg-drawer__headText { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cg-drawer__title {
  margin: 0;
  font-family: var(--font-sans), system-ui, sans-serif;
  font-size: 14px;
  line-height: 1.35;
  letter-spacing: -0.01em;
  font-weight: 600;
  color: var(--ink-primary);
}
.cg-drawer__subtitle {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--ink-muted);
}
.cg-drawer__close {
  flex: 0 0 auto;
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  background: transparent;
  color: var(--ink-muted);
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-drawer__close:hover {
  color: var(--ink-primary);
  background: var(--bg-hover);
  border-color: var(--border-default);
}
.cg-drawer__close:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.cg-drawer__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  color: var(--ink-secondary);
  font-size: 13px;
  line-height: 1.6;
}
.cg-drawer__footer {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
  background: var(--bg-elevated);
}
@media (max-width: 560px) {
  .cg-drawer__panel { max-width: none !important; }
}
@media (prefers-reduced-motion: reduce) {
  .cg-drawer__close { transition: none; }
}
`}</style>
      <button
        type="button"
        className="cg-drawer__backdrop"
        aria-label="Close panel"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="cg-drawer__panel"
        style={{ maxWidth: width }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
      >
        <div className="cg-drawer__head">
          <div className="cg-drawer__headText">
            <h2 className="cg-drawer__title" id={titleId}>
              {title}
            </h2>
            {subtitle ? (
              <p className="cg-drawer__subtitle" id={subtitleId}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="cg-drawer__close"
            onClick={onClose}
            aria-label="Close panel"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="cg-drawer__body">{children}</div>
        {footer ? <div className="cg-drawer__footer">{footer}</div> : null}
      </div>
    </div>
  );
}

export default Drawer;
