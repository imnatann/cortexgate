"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { Logo } from "@/components/brand/Logo";
import { signOut } from "@/app/auth/actions";
import { SearchDialog } from "@/components/ui/SearchDialog";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import {
  ChevronDownIcon,
  CloseIcon,
  CodeIcon,
  GaugeIcon,
  GlobeIcon,
  KeyIcon,
  LayersIcon,
  LedgerIcon,
  MenuIcon,
  RouteIcon,
  ServerIcon,
  ShieldIcon,
  TerminalIcon,
  WalletIcon,
} from "@/components/ui/icons";
import type { EdgeBadge } from "@/lib/db/queries";
import { usd } from "@/lib/format";

type NavIcon = ComponentType<{ size?: number; className?: string }>;

interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Core",
    items: [
      { label: "Overview", href: "/dashboard", icon: GaugeIcon },
      { label: "Playground", href: "/playground", icon: TerminalIcon },
      { label: "Model Orderbook", href: "/models", icon: LayersIcon },
      { label: "Server Combos", href: "/combos", icon: RouteIcon },
    ],
  },
  {
    title: "Developer",
    items: [
      { label: "API Keys", href: "/keys", icon: KeyIcon },
      { label: "Request Logs", href: "/logs", icon: LedgerIcon },
      { label: "Upstream Providers", href: "/providers", icon: ServerIcon },
      { label: "Guardrails", href: "/status#guardrails", icon: ShieldIcon },
    ],
  },
  {
    title: "Marketplace & Docs",
    items: [
      { label: "Credits Wallet", href: "/wallet", icon: WalletIcon },
      { label: "Publisher Pool", href: "/publisher", icon: ServerIcon },
      { label: "API Docs", href: "/docs", icon: CodeIcon },
      { label: "Edge Status", href: "/status", icon: GlobeIcon },
    ],
  },
];

const RANGES = [
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const SIDEBAR_KEY = "cg-sidebar";

interface ConsoleShellProps {
  active: string;
  title: string;
  eyebrow?: string;
  breadcrumb?: string;
  actions?: ReactNode;
  variant?: "default" | "workspace";
  /** Ledger head, so the sidebar and the wallet page cannot disagree. */
  balance: number;
  /** Nearest edge PoP, rendered in the chrome. */
  edgeBadge: EdgeBadge;
  children: ReactNode;
}

export default function ConsoleShell({
  active,
  title,
  eyebrow = "Console",
  breadcrumb,
  actions,
  variant = "default",
  balance,
  edgeBadge,
  children,
}: ConsoleShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [range, setRange] = useState("24h");
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerButtonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const rangeId = useId();

  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === "rail");
    } catch {
      /* storage can be blocked; the sidebar stays expanded for this session */
    }
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.getElementById("cg-sidebar")?.querySelector<HTMLButtonElement>(".cg-shell__drawerClose")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setDrawerOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      const sidebar = document.getElementById("cg-sidebar");
      const focused = document.activeElement;
      if (sidebar && focused && sidebar.contains(focused)) {
        drawerButtonRef.current?.focus();
      }
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? "rail" : "full");
      } catch {
        /* storage can be blocked; the rail still toggles for this session */
      }
      return next;
    });
  }

  function handleRangeChange(next: string) {
    setRange(next);
    const target = next === "24h" ? pathname : `${pathname}?range=${next}`;
    router.replace(target, { scroll: false });
  }

  const rangeLabel = RANGES.find((entry) => entry.value === range)?.label ?? "Last 24 hours";
  const trail = breadcrumb ?? `Console / ${title}`;
  const rail = collapsed;
  const shortAddress = "0x8a...4f";

  return (
    <div className="cg-shell" data-rail={rail ? "true" : "false"}>
      <style>{SHELL_CSS}</style>

      <aside
        className="cg-shell__sidebar"
        id="cg-sidebar"
        data-open={drawerOpen ? "true" : "false"}
        aria-label="Console navigation"
      >
        <div className="cg-shell__brand">
          <Link className="cg-shell__brandlink" href="/dashboard" aria-label="CortexGate console home">
            <Logo size={24} wordmark={!rail} />
          </Link>
          <button
            type="button"
            className="cg-shell__railToggle"
            aria-pressed={rail}
            aria-label={rail ? "Expand navigation" : "Collapse navigation"}
            title={rail ? "Expand navigation" : "Collapse navigation"}
            onClick={toggleCollapsed}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path
                d={rail ? "M6 3.5 10.5 8 6 12.5" : "M10 3.5 5.5 8 10 12.5"}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="cg-shell__drawerClose"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <nav className="cg-shell__nav" aria-label="Console sections">
          {NAV_GROUPS.map((group) => (
            <div className="cg-shell__group" key={group.title}>
              <p className="cg-shell__groupTitle">{group.title}</p>
              <ul className="cg-shell__list">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href === active;
                  return (
                    <li key={item.href}>
                      <Link
                        className="cg-shell__link"
                        href={item.href}
                        data-active={isActive ? "true" : "false"}
                        aria-current={isActive ? "page" : undefined}
                        aria-label={rail ? item.label : undefined}
                        title={rail ? item.label : undefined}
                      >
                        <span className="cg-shell__linkIcon" aria-hidden="true">
                          <Icon size={16} />
                        </span>
                        <span className="cg-shell__linkLabel">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="cg-shell__balance">
          <span className="cg-shell__balanceValue" title="Pay-as-you-go balance">
            {usd(balance)}
          </span>
          <Link className="cg-shell__topup" href="/wallet" aria-label="Top up credits">
            <span aria-hidden="true">+</span>
            <span className="cg-shell__topupLabel">Top up</span>
          </Link>
        </div>

        <span
          className="cg-shell__sandbox"
          title="Balances, traces and publisher payouts on this console are generated demo data."
        >
          <span aria-hidden="true">i</span>
          Sandbox data
        </span>

        <div className="cg-shell__legal">
          <Link className="cg-shell__legalLink" href="/terms">
            Terms
          </Link>
          <Link className="cg-shell__legalLink" href="/privacy">
            Privacy
          </Link>
          <Link className="cg-shell__legalLink" href="/refund-policy">
            Refunds
          </Link>
        </div>
      </aside>

      {drawerOpen ? (
        <button
          type="button"
          className="cg-shell__backdrop"
          aria-label="Close navigation"
          tabIndex={-1}
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}

      <div className="cg-shell__body">
        <header className="cg-shell__topbar">
          <div className="cg-shell__barLeft">
            <button
              ref={drawerButtonRef}
              type="button"
              className="cg-shell__navToggle"
              aria-expanded={drawerOpen}
              aria-controls="cg-sidebar"
              aria-label={drawerOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setDrawerOpen((open) => !open)}
            >
              <MenuIcon size={16} />
            </button>
            <nav className="cg-shell__breadcrumbNav" aria-label="Breadcrumb">
              <p className="cg-shell__breadcrumb">{trail}</p>
            </nav>
          </div>

          <div className="cg-shell__search">
            <SearchDialog label="Search models, combos, request IDs" variant="pill" />
          </div>

          <div className="cg-shell__barRight">
            <Link className="cg-shell__edge" href="/status">
              <span className="cg-shell__edgeDot" aria-hidden="true" />
              <span className="cg-shell__edgePop">{edgeBadge.pop}</span>
              <span className="cg-shell__edgeMs">{edgeBadge.ms}ms</span>
            </Link>

            <label className="cg-visually-hidden" htmlFor={rangeId}>
              Time range
            </label>
            <select
              id={rangeId}
              className="cg-shell__select"
              value={range}
              onChange={(event) => handleRangeChange(event.currentTarget.value)}
            >
              {RANGES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <ThemeSwitcher />

            <div className="cg-shell__avatarWrap" ref={menuRef}>
              <button
                ref={menuButtonRef}
                type="button"
                className="cg-shell__avatar"
                aria-expanded={menuOpen}
                aria-controls={menuId}
                aria-haspopup="menu"
                aria-label={`Account menu, wallet ${shortAddress}`}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <span className="cg-shell__avatarText">{shortAddress}</span>
                <ChevronDownIcon size={12} className="cg-shell__chevron" />
              </button>
              {menuOpen ? (
                <div className="cg-shell__menu" id={menuId} role="menu" aria-label="Account">
                  <p className="cg-shell__menuHead">Signed in as {shortAddress}</p>
                  <Link className="cg-shell__menuItem" role="menuitem" href="/wallet">
                    Credits wallet
                  </Link>
                  <Link className="cg-shell__menuItem" role="menuitem" href="/keys">
                    API keys
                  </Link>
                  <form action={signOut} role="none">
                    <button type="submit" role="menuitem" className="cg-shell__menuItem cg-shell__signout">
                      Sign out
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="cg-shell__main" id="main" data-variant={variant} tabIndex={-1}>
          {variant === "default" ? (
            <div className="cg-shell__header">
              <div className="cg-shell__headerText">
                {eyebrow ? <p className="cg-shell__eyebrow">{eyebrow}</p> : null}
                <h1 className="cg-shell__title">{title}</h1>
              </div>
              {actions ? <div className="cg-shell__actions">{actions}</div> : null}
            </div>
          ) : null}
          <p className="cg-shell__sr" role="status" aria-live="polite">
            {`Range set to ${rangeLabel}`}
          </p>
          <div className="cg-shell__content">{children}</div>
        </main>
      </div>
    </div>
  );
}

const SHELL_CSS = `
.cg-shell {
  --cg-sidebar-w: var(--sidebar-w, 228px);
  --cg-header-h: var(--header-h, 52px);
  --cg-container: var(--container, 1480px);
  --cg-gutter: var(--gutter, 24px);
  min-height: 100vh;
  background: var(--bg);
  color: var(--fg);
}
.cg-shell__sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 40;
  width: var(--cg-sidebar-w);
  display: flex;
  flex-direction: column;
  background: var(--bg-subtle);
  border-right: 1px solid var(--border);
  transition: width 160ms ease;
}
.cg-shell__brand {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  height: var(--cg-header-h);
  padding: 0 8px 0 16px;
  border-bottom: 1px solid var(--border);
}
.cg-shell__brandlink {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  color: var(--fg);
  text-decoration: none;
}
.cg-shell__brandlink:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.cg-shell__brandlink .cg-logo-word {
  font-size: 12px;
  letter-spacing: 0.14em;
}
.cg-shell__railToggle {
  flex: 0 0 auto;
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fg-muted);
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-shell__railToggle:hover {
  color: var(--fg);
  background: var(--surface-hover);
  border-color: var(--border);
}
.cg-shell__railToggle:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.cg-shell__drawerClose {
  display: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--fg-secondary);
  cursor: pointer;
}
.cg-shell__drawerClose:hover { color: var(--fg); background: var(--surface-hover); }
.cg-shell__drawerClose:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }

.cg-shell__nav {
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 6px 8px 12px;
}
.cg-shell__group + .cg-shell__group { margin-top: 2px; }
.cg-shell__groupTitle {
  margin: 0;
  padding: 14px 8px 6px;
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  /* Structural label, not meta text: secondary ink holds 4.5:1 on the sidebar well. */
  color: var(--fg-secondary);
}
.cg-shell__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.cg-shell__link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 32px;
  padding: 6px 8px;
  color: var(--fg-secondary);
  font-size: 13px;
  line-height: 1.3;
  text-decoration: none;
  transition: background-color 120ms ease, color 120ms ease;
}
.cg-shell__link:hover { background: var(--surface-hover); color: var(--fg); }
.cg-shell__link:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
.cg-shell__link[data-active="true"] {
  background: var(--accent-soft);
  color: var(--fg);
  font-weight: 500;
}
.cg-shell__link[data-active="true"]::before {
  content: "";
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 16px;
  background: var(--accent);
}
.cg-shell__link[data-active="true"] .cg-shell__linkIcon { color: var(--accent); }
.cg-shell__linkIcon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--fg-muted);
}
.cg-shell__link:hover .cg-shell__linkIcon { color: var(--fg-secondary); }
.cg-shell__linkLabel {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cg-shell__balance {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 8px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  background: var(--surface);
}
.cg-shell__balanceValue {
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
  white-space: nowrap;
}
.cg-shell__topup {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--fg-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  text-decoration: none;
  white-space: nowrap;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-shell__topup:hover {
  color: var(--accent);
  background: var(--accent-soft);
  border-color: var(--accent);
}
.cg-shell__topup:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }

.cg-shell__legal {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  padding: 0 8px 8px;
}
.cg-shell__legalLink {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--fg-muted);
  font-size: 13px;
  line-height: 1.4;
  text-decoration: none;
}
.cg-shell__legalLink:hover { color: var(--fg-secondary); text-decoration: underline; }
.cg-shell__legalLink:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }

.cg-shell__sandbox {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  margin: 0 8px 4px;
  padding: 2px 8px;
  border: 1px solid var(--border-default);
  color: var(--fg-muted);
  font-size: 12px;
  line-height: 1.5;
}
.cg-shell__sandbox > span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  border: 1px solid currentColor;
  font-size: 9px;
  line-height: 1;
}

@media (min-width: 901px) {
  .cg-shell[data-rail="true"] .cg-shell__sidebar { width: 64px; }
  .cg-shell[data-rail="true"] .cg-shell__body { margin-left: 64px; }
  .cg-shell[data-rail="true"] .cg-shell__brand { padding: 0 6px; justify-content: center; }
  .cg-shell[data-rail="true"] .cg-shell__railToggle { margin-left: 2px; }
  .cg-shell[data-rail="true"] .cg-shell__link {
    justify-content: center;
    gap: 0;
    padding-inline: 0;
    min-height: 38px;
  }
  .cg-shell[data-rail="true"] .cg-shell__linkLabel { display: none; }
  .cg-shell[data-rail="true"] .cg-shell__groupTitle {
    font-size: 0;
    letter-spacing: 0;
    height: 1px;
    margin: 10px 6px;
    padding: 0;
    background: var(--border);
    overflow: hidden;
  }
  .cg-shell[data-rail="true"] .cg-shell__nav { padding-inline: 8px; }
  .cg-shell[data-rail="true"] .cg-shell__balance {
    flex-direction: column;
    gap: 6px;
    margin: 8px 6px;
    padding: 8px 4px;
  }
  .cg-shell[data-rail="true"] .cg-shell__balanceValue { font-size: 12px; letter-spacing: 0; }
  .cg-shell[data-rail="true"] .cg-shell__topupLabel { display: none; }
  .cg-shell[data-rail="true"] .cg-shell__topup { padding: 2px 6px; }
  .cg-shell[data-rail="true"] .cg-shell__legal { display: none; }
  .cg-shell[data-rail="true"] .cg-shell__sandbox { display: none; }
}

.cg-shell__body {
  margin-left: var(--cg-sidebar-w);
  min-width: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.cg-shell__topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  height: var(--cg-header-h);
  padding: 0 var(--cg-gutter);
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.cg-shell__barLeft {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 0 1 auto;
}
.cg-shell__breadcrumbNav { min-width: 0; }
.cg-shell__breadcrumb {
  margin: 0;
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--fg-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cg-shell__navToggle {
  display: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--fg-secondary);
  cursor: pointer;
}
.cg-shell__navToggle:hover { color: var(--fg); background: var(--surface-hover); }
.cg-shell__navToggle:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.cg-shell__search {
  display: flex;
  flex: 0 1 300px;
  min-width: 0;
  margin-left: auto;
}
.cg-shell__search > * { width: 100%; min-width: 0; }
.cg-shell__barRight {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}
.cg-shell__edge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--fg-secondary);
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  letter-spacing: 0.02em;
  text-decoration: none;
  white-space: nowrap;
  transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease;
}
.cg-shell__edge:hover {
  color: var(--fg);
  border-color: var(--border-strong);
  background: var(--surface-hover);
}
.cg-shell__edge:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.cg-shell__edgeDot {
  width: 6px;
  height: 6px;
  background: var(--success-fg);
  flex: 0 0 auto;
}
.cg-shell__edgeMs { color: var(--fg-muted); }
.cg-shell__select {
  appearance: none;
  height: 32px;
  padding: 0 26px 0 10px;
  border: 1px solid var(--border);
  background-color: var(--surface);
  color: var(--fg-secondary);
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  letter-spacing: 0.02em;
  cursor: pointer;
  background-image: linear-gradient(45deg, transparent 50%, var(--fg-muted) 50%),
    linear-gradient(135deg, var(--fg-muted) 50%, transparent 50%);
  background-position: calc(100% - 13px) 50%, calc(100% - 9px) 50%;
  background-size: 4px 4px, 4px 4px;
  background-repeat: no-repeat;
  transition: border-color 120ms ease, color 120ms ease;
}
.cg-shell__select:hover { color: var(--fg); border-color: var(--border-strong); }
.cg-shell__select:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.cg-shell__select option { background: var(--surface); color: var(--fg); }
.cg-shell__avatarWrap { position: relative; }
.cg-shell__avatar {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--fg-secondary);
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-shell__avatar:hover {
  color: var(--fg);
  background: var(--surface-hover);
  border-color: var(--border-strong);
}
.cg-shell__avatar:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.cg-shell__chevron { color: var(--fg-muted); flex: 0 0 auto; }
.cg-shell__menu {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 45;
  min-width: 196px;
  padding: 4px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  box-shadow: 0 16px 40px -16px rgba(0, 0, 0, 0.55);
}
.cg-shell__menuHead {
  margin: 4px 8px 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border);
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--fg-muted);
}
.cg-shell__menuItem {
  display: block;
  padding: 7px 8px;
  color: var(--fg-secondary);
  font-size: 13px;
  text-decoration: none;
}
.cg-shell__menuItem:hover { background: var(--surface-hover); color: var(--fg); }
.cg-shell__menuItem:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
/* A submit button, not a link: it posts the sign-out action. */
.cg-shell__signout {
  width: 100%;
  border: 0;
  background: none;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.cg-shell__main {
  flex: 1 1 auto;
  width: 100%;
  max-width: var(--cg-container);
  margin-inline: auto;
  padding: 24px var(--cg-gutter) 64px;
}
.cg-shell__main:focus { outline: none; }
.cg-shell__main[data-variant="workspace"] {
  max-width: none;
  height: calc(100vh - var(--cg-header-h));
  height: calc(100dvh - var(--cg-header-h));
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.cg-shell__content { min-width: 0; }
.cg-shell__main[data-variant="workspace"] .cg-shell__content {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
}
.cg-shell__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.cg-shell__headerText { min-width: 0; }
.cg-shell__eyebrow {
  margin: 0 0 6px;
  font-family: var(--font-mono), ui-monospace, monospace;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--fg-muted);
}
.cg-shell__title {
  margin: 0;
  font-size: 20px;
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-weight: 600;
  color: var(--fg);
}
.cg-shell__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.cg-shell__sr {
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
.cg-shell__backdrop {
  position: fixed;
  inset: 0;
  z-index: 39;
  border: 0;
  padding: 0;
  background: var(--overlay-scrim);
  backdrop-filter: blur(var(--overlay-blur));
  -webkit-backdrop-filter: blur(var(--overlay-blur));
  cursor: default;
}

@media (max-width: 1100px) {
  .cg-shell__search { flex-basis: 220px; }
}
@media (max-width: 900px) {
  .cg-shell__sidebar {
    z-index: 60;
    width: 272px;
    transform: translateX(-100%);
    visibility: hidden;
    transition: transform 160ms ease, visibility 160ms ease;
  }
  .cg-shell__sidebar[data-open="true"] { transform: none; visibility: visible; }
  .cg-shell__body { margin-left: 0; }
  .cg-shell__navToggle { display: inline-flex; }
  .cg-shell__railToggle { display: none; }
  .cg-shell__drawerClose { display: inline-flex; margin-left: auto; }
  .cg-shell__topbar { padding: 0 16px; gap: 10px; }
  .cg-shell__main { padding: 20px 16px 56px; }
  .cg-shell__main[data-variant="workspace"] {
    padding: 0;
    height: auto;
    min-height: calc(100dvh - var(--cg-header-h));
    overflow: visible;
  }
  .cg-shell__main[data-variant="workspace"] .cg-shell__content {
    height: auto;
    flex: 0 0 auto;
  }
  .cg-shell__breadcrumb { font-size: 12px; }
  .cg-shell__search { flex: 1 1 40px; min-width: 32px; }
  .cg-shell__select { display: none; }
}
@media (max-width: 640px) {
  .cg-shell__breadcrumbNav { display: none; }
  .cg-shell__edgePop { display: none; }
  .cg-shell__edgeMs { display: none; }
  .cg-shell__avatarText { display: none; }
  .cg-shell__avatar { padding: 0 6px; }
}
@media (prefers-reduced-motion: reduce) {
  .cg-shell__sidebar,
  .cg-shell__link,
  .cg-shell__topup,
  .cg-shell__railToggle,
  .cg-shell__select { transition: none; }
}
`;
