"use client";

import { useRef, type KeyboardEvent } from "react";
import { classNames } from "@/lib/format";

export interface TabItem {
  id: string;
  label: string;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * WAI-ARIA tabs with automatic activation. Tab ids follow `tab-<id>`; pages
 * render only the active panel, so a tab must not reference an absent panel.
 */
export default function Tabs({
  items,
  value,
  onChange,
  ariaLabel,
  size = "md",
  className,
}: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null);

  function focusAt(index: number) {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>("[role='tab']");
    buttons?.[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = items.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;

    event.preventDefault();
    const target = items[next];
    if (!target) return;
    onChange(target.id);
    focusAt(next);
  }

  return (
    <div className={classNames("cg-tabs", className)} data-size={size}>
      <style>{`
.cg-tabs {
  display: inline-block;
  vertical-align: middle;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  border-bottom: 1px solid var(--border);
}
.cg-tabs::-webkit-scrollbar { display: none; }
.cg-tabs [role="tablist"] {
  display: flex;
  align-items: stretch;
  gap: 0;
  min-width: max-content;
}
.cg-tabs [role="tab"] {
  appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--radius-control) var(--radius-control) 0 0;
  background: transparent;
  color: var(--fg-secondary);
  font-family: var(--font-sans), system-ui, sans-serif;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: inset 0 -2px 0 transparent;
  transition: color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
}
.cg-tabs[data-size="sm"] [role="tab"] {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}
.cg-tabs [role="tab"]:hover {
  color: var(--fg);
  background: var(--surface-hover);
}
.cg-tabs [role="tab"][aria-selected="true"] {
  color: var(--fg);
  font-weight: 600;
  box-shadow: inset 0 -2px 0 var(--accent);
}
.cg-tabs [role="tab"][aria-selected="true"]:hover {
  background: var(--accent-soft);
  color: var(--fg);
}
.cg-tabs [role="tab"]:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
@media (prefers-reduced-motion: reduce) {
  .cg-tabs [role="tab"] { transition: none; }
}
`}</style>
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        aria-orientation="horizontal"
      >
        {/* Pages render only the active panel, so no tab may reference a panel that is absent. */}
        {items.map((item, index) => {
          const selected = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
