import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { WarpFooterBanner } from "@/components/site/WarpFooterBanner";

type FooterColumn = {
  heading: string;
  legal?: boolean;
  links: { label: string; href: string }[];
};

const COLUMNS: FooterColumn[] = [
  {
    heading: "Platform",
    links: [
      { label: "Model orderbook", href: "/models" },
      { label: "Routing studio", href: "/combos" },
      { label: "Playground", href: "/playground" },
      { label: "Credits wallet", href: "/wallet" },
      { label: "About", href: "/about" },
    ],
  },
  {
    heading: "Developers",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "API keys", href: "/keys" },
      { label: "Request logs", href: "/logs" },
      { label: "Edge status", href: "/status" },
    ],
  },
  {
    heading: "Compliance",
    legal: true,
    links: [
      { label: "Terms of service", href: "/terms" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Refund policy", href: "/refund-policy" },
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
              <Logo size={24} wordmark />
            </Link>
            <p className="cg-footer-desc">
              One endpoint for pooled frontier models. Per-token billing, no monthly fee, publisher
              capacity metered at the edge.
            </p>
            <p className="cg-footer-note">Demo build. Figures are illustrative.</p>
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
          </span>
        </div>
      </div>
      <WarpFooterBanner />
    </footer>
  );
}
