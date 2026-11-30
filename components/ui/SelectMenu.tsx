"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import { CheckIcon, ChevronDownIcon } from "@/components/ui/icons";
import { classNames } from "@/lib/format";
import styles from "./SelectMenu.module.css";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
  badge?: string;
  provider?: string;
}

interface SelectMenuProps {
  id?: string;
  name?: string;
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  size?: "sm" | "md";
  variant?: "default" | "ghost";
  align?: "start" | "end";
  minMenuWidth?: number;
  disabled?: boolean;
  className?: string;
}

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 6;

export default function SelectMenu({
  id,
  name,
  options,
  value,
  onChange,
  placeholder = "Select option",
  ariaLabel,
  ariaLabelledBy,
  size = "md",
  variant = "default",
  align = "start",
  minMenuWidth,
  disabled = false,
  className,
}: SelectMenuProps) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const listboxId = `${autoId}-listbox`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const selectedIndex = Math.max(
    0,
    options.findIndex((item) => item.value === value),
  );
  const selected = options.find((item) => item.value === value) ?? options[0] ?? null;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = Math.min(
      window.innerWidth - VIEWPORT_MARGIN * 2,
      Math.max(rect.width, minMenuWidth ?? rect.width),
    );
    const preferredLeft = align === "end" ? rect.right - menuWidth : rect.left;
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, preferredLeft),
      Math.max(VIEWPORT_MARGIN, window.innerWidth - menuWidth - VIEWPORT_MARGIN),
    );

    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_MARGIN;
    const menuEl = menuRef.current;
    const naturalHeight = menuEl?.scrollHeight ?? Math.min(288, options.length * 42 + 12);
    const placeAbove = spaceBelow < Math.min(200, naturalHeight) && spaceAbove > spaceBelow;
    const available = Math.max(120, placeAbove ? spaceAbove : spaceBelow);
    const cappedHeight = Math.min(296, available);
    const actualHeight = Math.min(naturalHeight, cappedHeight);
    const top = placeAbove
      ? Math.max(VIEWPORT_MARGIN, rect.top - MENU_GAP - actualHeight)
      : rect.bottom + MENU_GAP;

    setPosition({
      top,
      left,
      width: menuWidth,
      maxHeight: cappedHeight,
    });
  }, [align, minMenuWidth, options.length]);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition, options.length]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => updatePosition();
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      updatePosition();
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const activeNode = optionRefs.current[activeIndex];
    activeNode?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function openMenu(focusIdx = selectedIndex) {
    if (disabled || options.length === 0) return;
    setActiveIndex(Math.min(Math.max(0, focusIdx), options.length - 1));
    setOpen(true);
    requestAnimationFrame(() => {
      updatePosition();
    });
  }

  function commit(index: number) {
    const chosen = options[index];
    if (!chosen) return;
    onChange(chosen.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openMenu(
          event.key === "ArrowDown"
            ? Math.min(options.length - 1, selectedIndex)
            : selectedIndex,
        );
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((idx) => (idx + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((idx) => (idx - 1 + options.length) % options.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      commit(activeIndex);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div
      className={classNames(styles.root, className)}
      data-size={size}
      data-variant={variant}
      data-open={open ? "true" : "false"}
    >
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-activedescendant={open ? `${listboxId}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        className={styles.trigger}
        onClick={() => {
          if (open) setOpen(false);
          else openMenu(selectedIndex);
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={styles.triggerValue}>
          {selected?.provider ? (
            <ProviderIcon provider={selected.provider} size={size === "sm" ? 13 : 14} />
          ) : null}
          <span className={styles.triggerLabel}>{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDownIcon size={13} className={styles.chevron} />
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel ?? "Options"}
              className={styles.menu}
              style={{
                top: position ? `${position.top}px` : "-9999px",
                left: position ? `${position.left}px` : "-9999px",
                width: position ? `${position.width}px` : "auto",
                maxHeight: position ? `${position.maxHeight}px` : "288px",
                visibility: position ? "visible" : "hidden",
              }}
            >
              {options.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;
                return (
                  <button
                    key={option.value}
                    ref={(node) => {
                      optionRefs.current[index] = node;
                    }}
                    id={`${listboxId}-opt-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-active={isActive ? "true" : "false"}
                    data-selected={isSelected ? "true" : "false"}
                    className={styles.option}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => commit(index)}
                  >
                    {option.provider ? (
                      <span className={styles.optionIcon}>
                        <ProviderIcon provider={option.provider} size={14} />
                      </span>
                    ) : null}
                    <span className={styles.optionText}>
                      <span className={styles.optionLabel}>{option.label}</span>
                      {option.hint ? <span className={styles.optionHint}>{option.hint}</span> : null}
                    </span>
                    {option.badge ? <span className={styles.optionBadge}>{option.badge}</span> : null}
                    <span className={styles.optionCheck} aria-hidden="true">
                      {isSelected ? <CheckIcon size={13} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
