"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, SearchIcon } from "@/components/ui/icons";

type RouteEntry = { href: string; label: string; group: string };

/* Every entry resolves to a route that exists in this app. */
const ROUTES: RouteEntry[] = [
  { href: "/", label: "Overview (Home Landing)", group: "Site" },
  { href: "/auth", label: "Sign in & claim $2 credit", group: "Site" },
  { href: "/about", label: "About CortexGate", group: "Site" },
  { href: "/contact", label: "Contact & Enterprise desk", group: "Site" },
  { href: "/docs", label: "API documentation", group: "Site" },
  { href: "/status", label: "Edge status & guardrails", group: "Site" },
  { href: "/playground", label: "Playground arena", group: "Console" },
  { href: "/combos", label: "Routing studio & chaos sim", group: "Console" },
  { href: "/models", label: "Model orderbook", group: "Console" },
  { href: "/dashboard", label: "Gateway overview", group: "Console" },
  { href: "/keys", label: "API keys manager", group: "Console" },
  { href: "/logs", label: "Request logs & traces", group: "Console" },
  { href: "/providers", label: "Upstream providers & BYOK", group: "Console" },
  { href: "/wallet", label: "Credits wallet", group: "Console" },
  { href: "/publisher", label: "Publisher pool & payouts", group: "Console" },
  { href: "/terms", label: "Terms of service", group: "Legal" },
  { href: "/privacy", label: "Privacy policy", group: "Legal" },
  { href: "/refund-policy", label: "Refund policy", group: "Legal" },
];

/*
  Several SearchDialog instances can be mounted at once (site header plus the
  console topbar). A module-level registry keeps the shortcut from opening two
  dialogs: the first mounted instance answers while nothing is open, and an open
  dialog only answers to its own shortcut.
*/
let nextDialogId = 0;
const mountedDialogs: number[] = [];
let openDialogId: number | null = null;

export function SearchDialog({
  label = "Search",
  className,
  variant = "pill",
}: {
  label?: string;
  className?: string;
  variant?: "pill" | "icon";
}) {
  const [dialogId] = useState(() => {
    const id = nextDialogId;
    nextDialogId += 1;
    return id;
  });

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return ROUTES;
    return ROUTES.filter(
      (route) =>
        route.label.toLowerCase().includes(needle) ||
        route.href.toLowerCase().includes(needle) ||
        route.group.toLowerCase().includes(needle),
    );
  }, [query]);

  useEffect(() => {
    setMounted(true);
  }, []);

  /* Instance registry so only one palette responds to the shortcut. */
  useEffect(() => {
    mountedDialogs.push(dialogId);
    return () => {
      const index = mountedDialogs.indexOf(dialogId);
      if (index !== -1) mountedDialogs.splice(index, 1);
      if (openDialogId === dialogId) openDialogId = null;
    };
  }, [dialogId]);

  /* Global shortcut: opens from anywhere in the app. */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (openDialogId !== null) {
        if (openDialogId === dialogId) setOpen(false);
        return;
      }
      if (mountedDialogs[0] === dialogId) setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogId]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  /* Focus, scroll lock, and focus restore for the open dialog. */
  useEffect(() => {
    if (!open) return;

    wasOpen.current = true;
    openDialogId = dialogId;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }

      if (event.key === "Tab") {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input',
        );
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (openDialogId === dialogId) openDialogId = null;
    };
  }, [open, dialogId]);

  useEffect(() => {
    if (open) return;
    setQuery("");
    setActive(0);
    if (wasOpen.current) triggerRef.current?.focus();
    wasOpen.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function handleListKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (results.length === 0 ? 0 : (current + 1) % results.length));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) =>
        results.length === 0 ? 0 : (current - 1 + results.length) % results.length,
      );
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = listRef.current?.querySelector<HTMLAnchorElement>(
        `[data-index="${active}"]`,
      );
      target?.click();
    }
  }

  const triggerClass = [
    variant === "pill" ? "cg-search-trigger" : "cg-search-icon-trigger",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClass}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={variant === "icon" ? label : undefined}
      >
        <SearchIcon size={15} className="cg-search-trigger-icon" />
        {variant === "pill" && (
          <>
            <span className="cg-search-trigger-label">{label}</span>
            <kbd className="cg-kbd" aria-hidden="true">
              ⌘K
            </kbd>
          </>
        )}
      </button>

      {mounted && open
        ? createPortal(
            <div
              className="cg-search-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              <div
                ref={dialogRef}
                className="cg-search"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onKeyDown={handleListKeyDown}
              >
                <h2 id={titleId} className="cg-visually-hidden">
                  Search routes
                </h2>
                <div className="cg-search-field">
                  <SearchIcon size={16} className="cg-search-icon" />
                  <input
                    ref={inputRef}
                    type="text"
                    className="cg-search-input"
                    placeholder="Search routes, console pages"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    role="combobox"
                    aria-expanded="true"
                    aria-controls="cg-search-list"
                    aria-autocomplete="list"
                    aria-activedescendant={results[active] ? `cg-search-opt-${active}` : undefined}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="cg-search-close"
                    onClick={() => setOpen(false)}
                    aria-label="Close search"
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>

                <div
                  className="cg-search-results"
                  ref={listRef}
                  id="cg-search-list"
                  role={results.length > 0 ? "listbox" : undefined}
                  aria-label={results.length > 0 ? "Routes" : undefined}
                >
                  {results.length === 0 ? (
                    <p className="cg-search-empty" role="status">
                      No route matches <span className="mono">{query.trim()}</span>. Try a page
                      name such as models, keys, or wallet.
                    </p>
                  ) : (
                    results.map((route, index) => (
                      <Link
                        key={route.href}
                        href={route.href}
                        id={`cg-search-opt-${index}`}
                        data-index={index}
                        role="option"
                        aria-selected={index === active}
                        className="cg-search-item"
                        data-active={index === active}
                        onMouseMove={() => setActive(index)}
                        onClick={() => setOpen(false)}
                      >
                        <span className="cg-search-item-label">{route.label}</span>
                        <span className="cg-search-path">{route.href}</span>
                      </Link>
                    ))
                  )}
                </div>

                <div className="cg-search-foot">
                  <span>
                    <kbd className="cg-kbd">↑</kbd>
                    <kbd className="cg-kbd">↓</kbd>
                    move
                  </span>
                  <span>
                    <kbd className="cg-kbd">↵</kbd>
                    open
                  </span>
                  <span>
                    <kbd className="cg-kbd">esc</kbd>
                    close
                  </span>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
