"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { SearchDialog } from "@/components/ui/SearchDialog";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";

interface NavItem {
  label: string;
  href: string;
  /** Extra routes that should light up the same item, such as the legal pages. */
  also?: string[];
}

const NAV: NavItem[] = [
  { label: "Playground", href: "/playground" },
  { label: "Routing", href: "/combos" },
  { label: "Models", href: "/models" },
  { label: "Credits & Pool", href: "/#credits" },
  { label: "Security", href: "/status" },
  { label: "FAQ", href: "/#faq" },
  { label: "Legal", href: "/terms", also: ["/privacy", "/refund-policy"] },
];

function isCurrent(href: string, also: string[] | undefined, active: string | undefined): boolean {
  if (!active) return false;
  return active === href || (also?.includes(active) ?? false);
}

export function SiteHeader({ active }: { active?: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback((returnFocus: boolean) => {
    setMenuOpen(false);
    if (returnFocus) menuButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      panelRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    }, 0);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen, closeMenu]);

  useEffect(() => {
    function onResize() {
      if (window.innerWidth >= 1120 && menuOpen) closeMenu(false);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [menuOpen, closeMenu]);

  return (
    <header className="cg-header">
      <div className="cg-header-inner">
        <Link href="/" className="cg-brand" aria-label="CortexGate home">
          <Logo size={26} wordmark />
        </Link>

        <nav className="cg-nav" aria-label="Primary">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="cg-nav-link"
              aria-current={isCurrent(item.href, item.also, active) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="cg-header-right">
          <Link href="/status" className="pill cg-status">
            <span className="status-dot" aria-hidden="true" />
            <span className="cg-visually-hidden">Edge uptime</span>
            <span className="mono">99.999%</span>
          </Link>

          <SearchDialog label="Search" />

          <ThemeSwitcher />

          <Link href="/auth" className="btn btn-solid cg-header-cta">
            Get API key
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            className="cg-menu-btn"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? "cg-mobile-menu" : undefined}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((current) => !current)}
          >
            {menuOpen ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="cg-mobile-panel" id="cg-mobile-menu" ref={panelRef}>
          <nav aria-label="Primary mobile">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="cg-mobile-link"
                aria-current={isCurrent(item.href, item.also, active) ? "page" : undefined}
                onClick={() => closeMenu(false)}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="cg-mobile-extra">
            <Link href="/status" className="pill cg-mobile-status">
              <span className="status-dot" aria-hidden="true" />
              <span className="mono">99.999% uptime</span>
              <span className="muted">Status</span>
            </Link>
            <Link href="/auth" className="btn btn-solid" onClick={() => closeMenu(false)}>
              Get API key
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
