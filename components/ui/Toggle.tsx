"use client";

import { useId } from "react";
import { classNames } from "@/lib/format";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export default function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
}: ToggleProps) {
  const id = useId();
  const descId = `${id}-desc`;

  return (
    <div className={classNames("cg-toggle", className)} data-disabled={disabled || undefined}>
      <style>{`
.cg-toggle { display: block; }
.cg-toggle__label {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-height: 44px;
  padding: 10px 0;
  cursor: pointer;
}
.cg-toggle[data-disabled] .cg-toggle__label { cursor: not-allowed; opacity: 0.55; }
.cg-toggle__input {
  appearance: none;
  -webkit-appearance: none;
  flex: 0 0 auto;
  position: relative;
  width: 34px;
  height: 20px;
  margin: 1px 0 0;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-sunken);
  cursor: inherit;
  transition: background-color 160ms ease, border-color 160ms ease;
}
.cg-toggle__input::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 2px;
  width: 14px;
  height: 14px;
  margin-top: -7px;
  border-radius: var(--radius-pill);
  background: var(--fg-muted);
  transition: transform 160ms ease, background-color 160ms ease;
}
.cg-toggle__input:checked {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
}
.cg-toggle__input:checked::after {
  background: #ffffff;
  transform: translateX(14px);
}
.cg-toggle__input:hover:not(:disabled) { border-color: var(--fg-muted); }
.cg-toggle__input:checked:hover:not(:disabled) {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  filter: brightness(0.95);
}
.cg-toggle__input:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.cg-toggle__input:disabled { cursor: not-allowed; }
.cg-toggle__text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.cg-toggle__title {
  font-family: var(--font-sans), system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.4;
  color: var(--fg);
  font-weight: 500;
}
.cg-toggle__desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--fg-muted);
  max-width: 56ch;
}
@media (prefers-reduced-motion: reduce) {
  .cg-toggle__input, .cg-toggle__input::after { transition: none; }
}
`}</style>
      <label className="cg-toggle__label" htmlFor={id}>
        <input
          id={id}
          className="cg-toggle__input"
          type="checkbox"
          role="switch"
          checked={checked}
          aria-checked={checked}
          disabled={disabled}
          aria-describedby={description ? descId : undefined}
          onChange={(event) => onChange(event.currentTarget.checked)}
        />
        <span className="cg-toggle__text">
          <span className="cg-toggle__title">{label}</span>
          {description ? (
            <span className="cg-toggle__desc" id={descId}>
              {description}
            </span>
          ) : null}
        </span>
      </label>
    </div>
  );
}
