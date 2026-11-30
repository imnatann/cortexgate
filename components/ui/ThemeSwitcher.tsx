"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/ui/icons";
import { THEMES, THEME_STORAGE_KEY, isThemeId, type ThemeId } from "@/lib/themes";
import {
  THEME_COOKIE,
  allowsPreferenceCookies,
  writeBrowserCookie,
} from "@/lib/cookies";

const POPOVER_WIDTH = 248;
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 8;

const ORDER = THEMES.map((entry) => entry.id);

const GROUPS = [
  { label: "Light themes", themes: THEMES.filter((entry) => entry.scheme === "light") },
  { label: "Dark themes", themes: THEMES.filter((entry) => entry.scheme === "dark") },
];

function applyTheme(id: ThemeId) {
  const definition = THEMES.find((entry) => entry.id === id) ?? THEMES[0];
  const root = document.documentElement;
  root.setAttribute("data-theme", definition.id);
  root.setAttribute("data-scheme", definition.scheme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, definition.id);
  } catch {
    /* storage can be blocked; the theme still applies for this session */
  }
  if (allowsPreferenceCookies()) {
    writeBrowserCookie(THEME_COOKIE, encodeURIComponent(definition.id));
  }
}

function isTextField(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

export function ThemeSwitcher({
  className,
  align = "end",
}: {
  className?: string;
  align?: "start" | "end";
}) {
  /*
    Server render and the first client render both show the default theme, so
    the markup matches. The effect adopts whatever the bootstrap script applied.
  */
  const [theme, setTheme] = useState<ThemeId>(THEMES[0].id);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const popoverId = useId();

  const current = THEMES.find((entry) => entry.id === theme) ?? THEMES[0];

  useEffect(() => {
    const attribute = document.documentElement.getAttribute("data-theme");
    if (isThemeId(attribute)) setTheme(attribute);
  }, []);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const select = useCallback(
    (id: ThemeId) => {
      applyTheme(id);
      setTheme(id);
      close(true);
    },
    [close],
  );

  /* Place the popover against the trigger, flipping above when it would clip. */
  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = popoverRef.current?.offsetWidth ?? POPOVER_WIDTH;
    const height = popoverRef.current?.offsetHeight ?? 0;
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN);
    const preferredLeft = align === "end" ? rect.right - width : rect.left;
    const left = Math.min(Math.max(VIEWPORT_MARGIN, preferredLeft), maxLeft);
    let top = rect.bottom + POPOVER_GAP;
    if (height > 0 && top + height > window.innerHeight - VIEWPORT_MARGIN) {
      const above = rect.top - height - POPOVER_GAP;
      top =
        above >= VIEWPORT_MARGIN
          ? above
          : Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN);
    }
    setPosition({ top, left });
  }, [align]);

  /* ⌘⇧T / Ctrl+Shift+T cycles the registry order from anywhere on the page. */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return;
      if (event.key.toLowerCase() !== "t") return;
      if (isTextField(event.target)) return;
      event.preventDefault();
      const active = document.documentElement.getAttribute("data-theme");
      const index = THEMES.findIndex((entry) => entry.id === active);
      const next = THEMES[(index + 1) % THEMES.length] ?? THEMES[0];
      applyTheme(next.id);
      setTheme(next.id);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;

    place();

    const frame = window.requestAnimationFrame(() => {
      place();
      const index = ORDER.indexOf(theme);
      rowRefs.current[index]?.focus();
    });

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (target && (rootRef.current?.contains(target) || popoverRef.current?.contains(target))) {
        return;
      }
      setOpen(false);
      setPosition(null);
    }

    function onReflow() {
      place();
    }

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open, place, theme]);

  function onTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      rowRefs.current[ORDER.indexOf(theme)]?.focus();
    }
  }

  function onPopoverKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      /* Hand focus back to the trigger so the browser continues from there. */
      close(true);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    event.preventDefault();
    const rows = rowRefs.current.filter((row): row is HTMLButtonElement => row !== null);
    if (rows.length === 0) return;
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const next =
      index === -1
        ? delta === 1
          ? 0
          : rows.length - 1
        : (index + delta + rows.length) % rows.length;
    rows[next]?.focus();
  }

  function onPopoverBlur(event: ReactFocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (
      next instanceof Node &&
      (rootRef.current?.contains(next) || popoverRef.current?.contains(next))
    ) {
      return;
    }
    setOpen(false);
    setPosition(null);
  }

  return (
    <div ref={rootRef} className={className ? `cg-ts ${className}` : "cg-ts"}>
      <style>{SWITCHER_CSS}</style>

      <button
        ref={triggerRef}
        type="button"
        className="cg-ts__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`Theme: ${current.name}`}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="cg-ts__dot" aria-hidden="true" />
        <span className="cg-ts__label">{current.name}</span>
      </button>

      {open
        ? createPortal(
            <div
              ref={popoverRef}
              id={popoverId}
              className="cg-ts__pop"
              role="menu"
              aria-label="Theme"
              style={{
                top: position?.top ?? 0,
                left: position?.left ?? 0,
                visibility: position ? "visible" : "hidden",
              }}
              onKeyDown={onPopoverKeyDown}
              onBlur={onPopoverBlur}
            >
              {GROUPS.map((group) => (
                <div
                  className="cg-ts__group"
                  role="group"
                  aria-label={group.label}
                  key={group.label}
                >
                  <p className="cg-ts__overline" aria-hidden="true">
                    {group.label}
                  </p>
                  {group.themes.map((entry) => {
                    const index = ORDER.indexOf(entry.id);
                    const selected = entry.id === theme;
                    return (
                      <button
                        key={entry.id}
                        ref={(node) => {
                          rowRefs.current[index] = node;
                        }}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        tabIndex={-1}
                        className="cg-ts__row"
                        data-active={selected ? "true" : "false"}
                        onClick={() => select(entry.id)}
                      >
                        <span className="cg-ts__chips" aria-hidden="true">
                          <span style={{ background: entry.swatch.canvas }} />
                          <span style={{ background: entry.swatch.surface }} />
                          <span style={{ background: entry.swatch.accent }} />
                        </span>
                        <span className="cg-ts__rowText">
                          <span className="cg-ts__rowName">{entry.name}</span>
                          <span className="cg-ts__rowSub">{entry.subtitle}</span>
                        </span>
                        {selected ? <CheckIcon size={14} className="cg-ts__check" /> : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

const SWITCHER_CSS = `
.cg-ts {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  min-width: 0;
}
.cg-ts__trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  max-width: 100%;
  padding: 0 10px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-control);
  background: var(--bg-surface);
  color: var(--ink-secondary);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}
.cg-ts__trigger:hover {
  border-color: var(--border-strong);
  background: var(--bg-hover);
  color: var(--ink-primary);
}
.cg-ts__trigger:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.cg-ts__dot {
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border-strong);
  background: linear-gradient(
    90deg,
    var(--bg-surface) 0 50%,
    var(--accent-primary) 50% 100%
  );
}
.cg-ts__label {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cg-ts__pop {
  position: fixed;
  z-index: 90;
  box-sizing: border-box;
  width: 248px;
  max-width: calc(100vw - 16px);
  padding: 6px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-card);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-pop);
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}
.cg-ts__group + .cg-ts__group {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border-subtle);
}
.cg-ts__overline {
  margin: 0;
  padding: 6px 8px 4px;
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ink-muted);
}
.cg-ts__row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 4px 8px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.cg-ts__row:hover {
  background: var(--bg-hover);
}
.cg-ts__row[data-active="true"] {
  background: var(--accent-tint);
}
.cg-ts__row:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
.cg-ts__chips {
  display: inline-flex;
  flex: 0 0 auto;
  width: 22px;
  height: 16px;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
}
.cg-ts__chips > span {
  display: block;
  flex: 1 1 0;
}
.cg-ts__rowText {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.cg-ts__rowName {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--ink-primary);
}
.cg-ts__rowSub {
  font-size: 12px;
  line-height: 1.2;
  color: var(--ink-muted);
}
.cg-ts__check {
  flex: 0 0 auto;
  color: var(--accent-text);
}
@media (max-width: 520px) {
  /* Keep the theme name: it is the only visible indicator of the active
     palette. The search field yields the width instead. */
  .cg-ts__trigger {
    padding: 0 8px;
    gap: 6px;
  }
  .cg-ts__label {
    font-size: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cg-ts__trigger,
  .cg-ts__pop {
    transition: none;
  }
}
`;
