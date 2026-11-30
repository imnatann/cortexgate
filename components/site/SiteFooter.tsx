import Link from "next/link";
import CookieSettingsButton from "@/components/site/CookieSettingsButton";
import { Logo } from "@/components/brand/Logo";

type FooterColumn = {
  heading: string;
  legal?: boolean;
  links: { label: string; href: string }[];
};

const COLUMNS: FooterColumn[] = [
  {
    heading: "Platform",
    links: [
      { label: "Orderbook", href: "/models" },
      { label: "Routing Studio", href: "/combos" },
      { label: "Playground", href: "/playground" },
      { label: "Wallet", href: "/wallet" },
      { label: "About", href: "/about" },
    ],
  },
  {
    heading: "Developers",
    links: [
      { label: "Docs", href: "/docs" },
      { label: "API Keys", href: "/keys" },
      { label: "Logs", href: "/logs" },
      { label: "Edge Status", href: "/status" },
    ],
  },
  {
    heading: "Compliance",
    legal: true,
    links: [
      { label: "Terms", href: "/terms" },
      { label: "Privacy", href: "/privacy" },
      { label: "Refunds", href: "/refund-policy" },
      { label: "Contact", href: "/contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="cg-footer">
      <div className="container">
        <div className="cg-footer-grid">
          <div className="cg-footer-brand">
            <Link href="/" className="cg-brand" aria-label="CortexGate home">
              <Logo size={20} wordmark />
            </Link>
            <p className="cg-footer-desc">
              One endpoint for pooled frontier models. Per-token billing, no monthly fee, publisher
              capacity metered at the edge.
            </p>
            <p className="cg-footer-note">Aurora Paper · Concept clearinghouse build</p>
          </div>

          {COLUMNS.map((column) => (
            <div
              className="cg-footer-col"
              key={column.heading}
              data-legal={column.legal ? "" : undefined}
            >
              <h2 className="cg-footer-heading">{column.heading}</h2>
              <ul className="cg-footer-links">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="cg-footer-bottom">
          <span>© 2026 CortexGate Protocol Inc.</span>
          <span className="cg-footer-status">
            <span className="dot" aria-hidden="true" />
            <span>38 anycast edge PoPs</span>
            <span aria-hidden="true">·</span>
            <span>P99 3.8ms overhead</span>
            <span aria-hidden="true">·</span>
            <Link href="/status">Status</Link>
            <span aria-hidden="true">·</span>
            <CookieSettingsButton />
          </span>
        </div>
      </div>
    </footer>
  );
}
