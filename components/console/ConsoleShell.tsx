"use client";

import {
  RANGE_COOKIE,
  SIDEBAR_COOKIE,
  allowsPreferenceCookies,
  readBrowserCookie,
  writeBrowserCookie,
} from "@/lib/cookies";
import SelectMenu from "@/components/ui/SelectMenu";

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
import { StagingBanner } from "@/components/ui/StagingBanner";
import { useEnvironment } from "@/components/ui/EnvironmentContext";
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
import type { UserRole } from "@/lib/data";
import type { EdgeBadge } from "@/lib/db/queries";
import { usd } from "@/lib/format";

type NavIcon = ComponentType<{ size?: number; className?: string }>;

function TicketIcon({ size = 15, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5V7Z" />
      <path d="M9.5 10.5h5M9.5 13.5h3.5" />
    </svg>
  );
}

interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  badge?: string;
  badgeTone?: "muted" | "accent" | "balance";
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function buildNavGroups(role: UserRole | undefined, openTicketsCount?: number): NavGroup[] {
  const ticketBadge =
    typeof openTicketsCount === "number" && openTicketsCount > 0
      ? String(openTicketsCount)
      : undefined;

  const groups: NavGroup[] = [
    {
      title: "Gateway",
      items: [
        { label: "Overview", href: "/dashboard", icon: GaugeIcon },
        { label: "Playground", href: "/playground", icon: TerminalIcon },
        { label: "Model Orderbook", href: "/models", icon: LayersIcon, badge: "154", badgeTone: "muted" },
        { label: "Server Combos", href: "/combos", icon: RouteIcon, badge: "STUDIO", badgeTone: "accent" },
      ],
    },
    {
      title: "Operations",
      items: [
        { label: "API Keys", href: "/keys", icon: KeyIcon },
        { label: "Request Logs", href: "/logs", icon: LedgerIcon },
        {
          label: "Support Tickets",
          href: "/tickets",
          icon: TicketIcon,
          badge: ticketBadge,
          badgeTone: "accent",
        },
        { label: "Edge & Guardrails", href: "/status", icon: GlobeIcon },
      ],
    },
    {
      title: "Billing & Docs",
      items: [
        { label: "Credits Wallet", href: "/wallet", icon: WalletIcon, badgeTone: "balance" },
        { label: "API Docs", href: "/docs", icon: CodeIcon },
      ],
    },
  ];

  if (role === "admin") {
    groups.push({
      title: "Admin",
      items: [
        { label: "Control Tower", href: "/admin", icon: ShieldIcon },
        { label: "Upstream & Static IPs", href: "/providers", icon: ServerIcon },
        { label: "Publisher Pool", href: "/publisher", icon: LayersIcon },
      ],
    });
  }

  return groups;
}

const RANGES = [
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const SIDEBAR_KEY = "cg-sidebar";

export interface ConsoleShellUser {
  email: string;
  role: UserRole;
}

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
  user?: ConsoleShellUser | null;
  openTicketsCount?: number;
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
  user,
  openTicketsCount,
  children,
}: ConsoleShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const envSummary = useEnvironment();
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
      setCollapsed(
        ((allowsPreferenceCookies() ? readBrowserCookie(SIDEBAR_COOKIE) : null) ??
          window.localStorage.getItem(SIDEBAR_KEY)) === "rail",
      );
    } catch {
      /* storage can be blocked */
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

  function writeSidebarPreference(next: boolean) {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, next ? "rail" : "full");
    } catch {
      /* ignore */
    }
    if (allowsPreferenceCookies()) {
      writeBrowserCookie(SIDEBAR_COOKIE, next ? "rail" : "full");
    }
  }

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      writeSidebarPreference(next);
      return next;
    });
  }

  function handleRangeChange(next: string) {
    setRange(next);
    if (allowsPreferenceCookies()) {
      writeBrowserCookie(RANGE_COOKIE, encodeURIComponent(next));
    }
    const target = next === "24h" ? pathname : `${pathname}?range=${next}`;
    router.replace(target, { scroll: false });
  }

  const rangeLabel = RANGES.find((entry) => entry.value === range)?.label ?? "Last 24 hours";
  const slugCrumb = active === "/" ? "overview" : active.replace(/^\//, "");
  const rail = collapsed;
  const shortAddress = "0x8a...4f";
  const navGroups = buildNavGroups(user?.role, openTicketsCount);
  const roleLabel = user ? (user.role === "admin" ? "ADMIN" : "USER") : null;
  const displayIdentity = user ? user.email : shortAddress;

  return (
    <div
      className="cg-shell"
      data-rail={rail ? "true" : "false"}
      data-staging={envSummary.isStaging ? "true" : "false"}
    >
      <style>{SHELL_CSS}</style>

      <aside
        className="cg-shell__sidebar"
        id="cg-sidebar"
        data-open={drawerOpen ? "true" : "false"}
        aria-label="Console navigation"
      >
        <div className="cg-shell__brand">
          <Link className="cg-shell__brandlink" href="/" aria-label="CortexGate home">
            <Logo size={20} wordmark={!rail} />
          </Link>
          {!rail ? (
            <span className="cg-shell__live" data-env={envSummary.env}>
              {envSummary.isStaging ? "STAGING" : envSummary.env === "development" ? "DEV" : "LIVE"}
            </span>
          ) : null}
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
          {navGroups.map((group) => (
            <div className="cg-shell__group" key={group.title}>
              <p className="cg-shell__groupTitle">{group.title}</p>
              <ul className="cg-shell__list">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href === active;
                  const badgeText = item.badgeTone === "balance" ? usd(balance) : item.badge;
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
                          <Icon size={15} />
                        </span>
                        <span className="cg-shell__linkLabel">{item.label}</span>
                        {!rail && badgeText ? (
                          <span
                            className="cg-shell__linkBadge"
                            data-tone={item.badgeTone ?? "muted"}
                          >
                            {badgeText}
                          </span>
                        ) : null}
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

        <div className="cg-shell__footRow">
          <Link className="cg-shell__footLink" href="/">
            ← Landing
          </Link>
          <Link className="cg-shell__footLink" href="/auth">
            Account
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
              <p className="cg-shell__breadcrumb">
                <span className="cg-shell__crumbPrefix">cortexgate /</span>{" "}
                <strong className="cg-shell__crumbActive">{breadcrumb ?? slugCrumb}</strong>
              </p>
            </nav>
          </div>

          <div className="cg-shell__search">
            <SearchDialog label="Search routes, models" variant="pill" />
          </div>

          <div className="cg-shell__barRight">
            <Link className="cg-shell__edge" href="/status">
              <span className="cg-shell__edgeDot" aria-hidden="true" />
              <span className="cg-shell__edgePop">{edgeBadge.pop}</span>
              <span className="cg-shell__edgeMs">{edgeBadge.ms}ms</span>
            </Link>

            <span className="cg-visually-hidden" id={rangeId}>
              Time range
            </span>
            <SelectMenu
              ariaLabelledBy={rangeId}
              size="sm"
              align="end"
              minMenuWidth={164}
              className="cg-shell__rangeMenu"
              value={range}
              onChange={handleRangeChange}
              options={RANGES}
            />

            <ThemeSwitcher />

            <div className="cg-shell__avatarWrap" ref={menuRef}>
              <button
                ref={menuButtonRef}
                type="button"
                className="cg-shell__avatar"
                aria-expanded={menuOpen}
                aria-controls={menuId}
                aria-haspopup="menu"
                aria-label={
                  user
                    ? `Account menu, ${user.email}, role ${user.role}`
                    : `Account menu, wallet ${shortAddress}`
                }
                onClick={() => setMenuOpen((open) => !open)}
              >
                {roleLabel ? (
                  <span className="cg-shell__rolePill" data-role={user?.role}>
                    {roleLabel}
                  </span>
                ) : null}
                <span className="cg-shell__avatarText" data-fallback={!user ? "true" : "false"}>
                  {displayIdentity}
                </span>
                <ChevronDownIcon size={12} className="cg-shell__chevron" />
              </button>
              {menuOpen ? (
                <div className="cg-shell__menu" id={menuId} role="menu" aria-label="Account">
                  <div className="cg-shell__menuHead">
                    <span className="cg-shell__menuIdentity" title={displayIdentity}>
                      {user ? user.email : `Signed in as ${shortAddress}`}
                    </span>
                    {roleLabel ? (
                      <span className="cg-shell__rolePill" data-role={user?.role}>
                        {roleLabel}
                      </span>
                    ) : null}
                  </div>
                  <Link className="cg-shell__menuItem" role="menuitem" href="/tickets">
                    Support tickets
                  </Link>
                  <Link className="cg-shell__menuItem" role="menuitem" href="/wallet">
                    Credits wallet
                  </Link>
                  <Link className="cg-shell__menuItem" role="menuitem" href="/keys">
                    API keys
                  </Link>
                  {user?.role === "admin" ? (
                    <Link className="cg-shell__menuItem" role="menuitem" href="/admin">
                      Control Tower
                    </Link>
                  ) : null}
                  <form action={signOut} role="none">
                    <button type="submit" role="menuitem" className="cg-shell__menuItem cg-shell__signout">
                      Sign out
                    </button>
                  </form>
                </div>
              ) : null}
            </div>

            <Link href="/wallet" className="btn btn-solid cg-shell__topupCta">
              + Top up
            </Link>
          </div>
        </header>

        <StagingBanner variant="console" role={user?.role} />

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
  --cg-sidebar-w: var(--sidebar-w, 240px);
  --cg-header-h: var(--header-h, 56px);
  --cg-container: var(--container, 1280px);
  --cg-gutter: var(--gutter, 24px);
  /* Height of the site announcement bar above the shell; set by AnnouncementBanner. */
  --cg-banner-h: var(--cg-announcement-h, 0px);
  min-height: calc(100vh - var(--cg-banner-h));
  background: var(--bg-canvas);
  color: var(--ink-primary);
}
.cg-shell__sidebar {
  position: fixed;
  top: var(--cg-banner-h, 0px);
  bottom: 0;
  left: 0;
  z-index: 40;
  width: var(--cg-sidebar-w);
  display: flex;
  flex-direction: column;
  background: var(--surface-sidebar);
  border-right: 1px solid var(--border-default);
  transition: width 160ms ease;
}
.cg-shell__brand {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--cg-header-h);
  padding: 0 12px 0 16px;
}
.cg-shell__brandlink {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  color: var(--ink-primary);
  text-decoration: none;
}
.cg-shell__live {
  padding: 2px 6px;
  border-radius: var(--radius-tag);
  border: 1px solid var(--status-ok-border);
  background: var(--status-ok-bg);
  color: var(--status-ok-ink);
  font-family: var(--font-code);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.cg-shell__live[data-env="staging"] {
  border-color: var(--status-warn-border);
  background: var(--status-warn-bg);
  color: var(--status-warn-ink);
}
.cg-shell__live[data-env="development"] {
  border-color: var(--status-info-border);
  background: var(--status-info-bg);
  color: var(--status-info-ink);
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
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink-muted);
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-shell__railToggle:hover {
  color: var(--ink-primary);
  background: var(--bg-hover);
  border-color: var(--border-default);
}
.cg-shell__drawerClose {
  display: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink-secondary);
  cursor: pointer;
}
.cg-shell__nav {
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 6px 12px 12px;
}
.cg-shell__group + .cg-shell__group { margin-top: 14px; }
.cg-shell__groupTitle {
  margin: 0 0 4px;
  padding: 4px 10px;
  font-family: var(--font-code);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-muted);
}
.cg-shell__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cg-shell__link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 6px 10px;
  border-radius: var(--radius-control);
  color: var(--ink-secondary);
  font-size: 12.5px;
  line-height: 1.3;
  text-decoration: none;
  transition: background-color 120ms ease, color 120ms ease;
}
.cg-shell__link:hover {
  background: var(--bg-surface);
  color: var(--ink-primary);
}
.cg-shell__link[data-active="true"] {
  background: var(--ink-primary);
  color: var(--ink-inverse);
  font-weight: 600;
}
.cg-shell__link[data-active="true"] .cg-shell__linkIcon {
  color: var(--ink-inverse);
}
.cg-shell__linkIcon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-muted);
}
.cg-shell__link:hover .cg-shell__linkIcon { color: var(--ink-primary); }
.cg-shell__linkLabel {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cg-shell__linkBadge {
  margin-left: auto;
  font-family: var(--font-code);
  font-size: 10px;
  font-weight: 500;
  line-height: 1.3;
}
.cg-shell__linkBadge[data-tone="muted"] {
  color: var(--ink-muted);
}
.cg-shell__link[data-active="true"] .cg-shell__linkBadge[data-tone="muted"] {
  color: color-mix(in srgb, var(--ink-inverse) 75%, transparent);
}
.cg-shell__linkBadge[data-tone="accent"] {
  padding: 1px 5px;
  border-radius: var(--radius-tag);
  background: color-mix(in srgb, var(--accent-coral) 14%, transparent);
  color: var(--accent-text);
  font-size: 9px;
}
.cg-shell__link[data-active="true"] .cg-shell__linkBadge[data-tone="accent"] {
  background: color-mix(in srgb, var(--ink-inverse) 16%, transparent);
  color: var(--ink-inverse);
}
.cg-shell__linkBadge[data-tone="balance"] {
  color: var(--status-ok-ink);
  font-weight: 600;
}
.cg-shell__link[data-active="true"] .cg-shell__linkBadge[data-tone="balance"] {
  color: var(--ink-inverse);
}

.cg-shell__balance {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 8px 12px;
  padding: 8px 10px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-inner);
  background: var(--bg-surface);
}
.cg-shell__balanceValue {
  font-family: var(--font-code);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ink-primary);
}
.cg-shell__topup {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-control);
  background: var(--bg-recessed);
  color: var(--ink-secondary);
  font-size: 11.5px;
  font-weight: 500;
  text-decoration: none;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.cg-shell__topup:hover {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.cg-shell__footRow {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
  font-family: var(--font-code);
  font-size: 11px;
  color: var(--ink-muted);
}
.cg-shell__footLink {
  color: var(--ink-muted);
  text-decoration: none;
}
.cg-shell__footLink:hover { color: var(--ink-primary); }

@media (min-width: 901px) {
  .cg-shell[data-rail="true"] .cg-shell__sidebar { width: 64px; }
  .cg-shell[data-rail="true"] .cg-shell__body { margin-left: 64px; }
  .cg-shell[data-rail="true"] .cg-shell__brand { padding: 0 6px; justify-content: center; }
  .cg-shell[data-rail="true"] .cg-shell__railToggle { margin-left: 2px; }
  .cg-shell[data-rail="true"] .cg-shell__link {
    justify-content: center;
    gap: 0;
    padding-inline: 0;
    min-height: 36px;
  }
  .cg-shell[data-rail="true"] .cg-shell__linkLabel { display: none; }
  .cg-shell[data-rail="true"] .cg-shell__groupTitle {
    font-size: 0;
    height: 1px;
    margin: 10px 6px;
    padding: 0;
    background: var(--border-default);
    overflow: hidden;
  }
  .cg-shell[data-rail="true"] .cg-shell__nav { padding-inline: 8px; }
  .cg-shell[data-rail="true"] .cg-shell__balance {
    flex-direction: column;
    gap: 6px;
    margin: 8px 6px;
    padding: 8px 4px;
  }
  .cg-shell[data-rail="true"] .cg-shell__balanceValue { font-size: 11px; }
  .cg-shell[data-rail="true"] .cg-shell__topupLabel { display: none; }
  .cg-shell[data-rail="true"] .cg-shell__footRow { display: none; }
}

.cg-shell__body {
  margin-left: var(--cg-sidebar-w);
  min-width: 0;
  min-height: calc(100vh - var(--cg-banner-h));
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
  gap: 10px;
  height: var(--cg-header-h);
  padding: 0 var(--cg-gutter);
  border-bottom: 1px solid var(--border-default);
  background: var(--header-bg);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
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
  font-family: var(--font-code);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cg-shell__crumbPrefix { color: var(--ink-muted); }
.cg-shell__crumbActive { color: var(--ink-primary); font-weight: 600; }
.cg-shell__navToggle {
  display: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink-secondary);
  cursor: pointer;
}
.cg-shell__search {
  display: flex;
  flex: 0 1 256px;
  min-width: 196px;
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
  border: 1px solid var(--border-default);
  border-radius: var(--radius-control);
  background: var(--bg-surface);
  color: var(--ink-secondary);
  font-family: var(--font-code);
  font-size: 11.5px;
  text-decoration: none;
  white-space: nowrap;
}
.cg-shell__edge:hover { border-color: var(--border-strong); color: var(--ink-primary); }
.cg-shell__edgeDot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--status-ok-ink);
  flex: 0 0 auto;
}
.cg-shell__edgeMs { color: var(--ink-muted); }
.cg-shell__rangeMenu {
  width: auto;
  min-width: 134px;
}
.cg-shell__avatarWrap { position: relative; flex: 0 0 auto; }
.cg-shell__avatar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  max-width: 240px;
  padding: 0 8px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-control);
  background: var(--bg-surface);
  color: var(--ink-secondary);
  font-family: var(--font-code);
  font-size: 11.5px;
  white-space: nowrap;
  cursor: pointer;
}
.cg-shell__avatar:hover { color: var(--ink-primary); border-color: var(--border-strong); }
.cg-shell__avatarText {
  min-width: 0;
  max-width: 148px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cg-shell__rolePill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  padding: 1px 5px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-tag);
  background: var(--bg-recessed);
  color: var(--ink-secondary);
  font-family: var(--font-code);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  line-height: 1.3;
  text-transform: uppercase;
}
.cg-shell__rolePill[data-role="admin"] {
  border-color: var(--status-info-border);
  background: var(--status-info-bg);
  color: var(--status-info-ink);
}
.cg-shell__chevron { color: var(--ink-muted); flex: 0 0 auto; }
.cg-shell__menu {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 45;
  min-width: 220px;
  max-width: 280px;
  padding: 6px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-card);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-pop);
}
.cg-shell__menuHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 4px 8px 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border-subtle);
  font-family: var(--font-code);
  font-size: 11px;
  color: var(--ink-muted);
}
.cg-shell__menuIdentity {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cg-shell__menuItem {
  display: block;
  padding: 7px 8px;
  border-radius: var(--radius-control);
  color: var(--ink-secondary);
  font-size: 12.5px;
  text-decoration: none;
}
.cg-shell__menuItem:hover { background: var(--bg-hover); color: var(--ink-primary); }
.cg-shell__signout {
  width: 100%;
  border: 0;
  background: none;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.cg-shell__topupCta {
  height: 32px;
  min-height: 32px;
  padding-inline: 12px;
  font-size: 12px;
}

.cg-shell__main {
  flex: 1 1 auto;
  width: 100%;
  max-width: var(--cg-container);
  margin-inline: auto;
  padding: 24px var(--cg-gutter) 56px;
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
.cg-shell[data-staging="true"] .cg-shell__main[data-variant="workspace"] {
  height: auto;
  flex: 1 1 0;
  min-height: 0;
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
  margin: 0 0 4px;
  font-family: var(--font-code);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent-text);
}
.cg-shell__title {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  letter-spacing: -0.025em;
  font-weight: 700;
  color: var(--ink-primary);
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
}

@media (max-width: 1180px) {
  .cg-shell__avatarText { max-width: 108px; }
}
@media (max-width: 1100px) {
  .cg-shell__search { flex: 0 1 196px; min-width: 0; }
  .cg-shell__edge { display: none; }
}
@media (max-width: 860px) {
  .cg-shell__search { flex: 0 0 auto; min-width: 0; width: auto; }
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
  .cg-shell__topbar { padding: 0 16px; gap: 8px; }
  .cg-shell__main { padding: 20px 16px 48px; }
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
  .cg-shell__rangeMenu { display: none; }
}
@media (max-width: 640px) {
  .cg-shell__breadcrumbNav { display: none; }
  .cg-shell__avatarText[data-fallback="false"] { display: none; }
  .cg-shell__avatar { padding: 0 6px; }
  .cg-shell__topupCta { display: none; }
}
`;
