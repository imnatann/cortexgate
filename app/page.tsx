import Link from "next/link";
import * as seo from "@/lib/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { WarpFooterBanner } from "@/components/site/WarpFooterBanner";
import { Logo } from "@/components/brand/Logo";
import ProviderIcon from "@/components/brand/ProviderIcon";
import SilkCanvas from "@/components/ui/SilkCanvas";
import RateEstimator from "@/components/landing/RateEstimator";
import Orderbook from "@/components/landing/Orderbook";
import FaqAccordion from "@/components/landing/FaqAccordion";
import {
  catalogModelCount,
  faqs,
  monthlyPlanUsd,
  starterGrantUsd,
  statusHeadline,
} from "@/lib/data";
import { getConsoleData } from "@/lib/db/queries";
import { ms, pct, usd } from "@/lib/format";
import "./landing.css";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "One gateway for pooled frontier models",
  description:
    "Route OpenAI, Anthropic and Responses requests through one endpoint, pay per token in USDC or card, and draw on pooled publisher capacity below list rates.",
  path: "/",
});

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: { "@type": "Answer", text: faq.answer },
  })),
};

export default async function Home() {
  const { combos, models, pops, providers } = await getConsoleData();
  const maxDiscount = models.length
    ? Math.max(...models.map((model) => model.discount))
    : 91;
  const edgePop = pops.find((pop) => pop.code === "SGP-01") ?? pops[0];
  const edgeMs = edgePop?.p99Ms ?? statusHeadline.globalP99Ms;
  const heroCombos = combos.slice(0, 3);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <SiteHeader active="/" />

      <main id="main">
        {/* Hero Atmosphere with Silk Contour Waves & Fiber-Optic Routing */}
        <section className="hero-atmosphere lp-hero-section" aria-label="CortexGate gateway overview">
          <SilkCanvas />
          <div className="lp-hero-inner">
            <div className="lp-hero-pill">
              <span className="lp-hero-pill-dot" aria-hidden="true" />
              <span>Pooled Inference Marketplace · No Subscriptions · Pay As You Go</span>
            </div>

            <h1 className="lp-hero-headline">
              One gateway.
              <br />
              <span className="text-luminous-blue">Every frontier model.</span>
            </h1>

            <p className="lp-hero-subcopy">
              Pool verified publisher capacity behind one OpenAI, Anthropic and Responses-compatible
              endpoint. Top up in USDC, QRIS, or card and route through server-side combos up to{" "}
              {pct(maxDiscount, 0)} below list.
            </p>

            <div className="lp-hero-ctas">
              <Link href="/auth" className="lp-split-cta">
                <span className="lp-split-cta-arrow" aria-hidden="true">
                  →
                </span>
                <span className="lp-split-cta-label">
                  Claim {usd(starterGrantUsd, 0)} free credit
                </span>
              </Link>
              <Link href="/combos" className="lp-hero-btn-sec">
                Routing Studio
              </Link>
              <Link href="/playground" className="lp-hero-btn-tert">
                Live Playground
              </Link>
            </div>

            {/* Fiber-Optic Smart Routing Diagram */}
            <div className="lp-fiber-wrap">
              <svg
                className="lp-fiber-svg"
                viewBox="0 0 1000 220"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M 190 55 C 325 55, 380 110, 472 110"
                  fill="none"
                  stroke="#FDE68A"
                  strokeWidth="1.5"
                  opacity="0.8"
                />
                <path
                  d="M 190 55 C 325 55, 380 110, 472 110"
                  fill="none"
                  stroke="#FFFBEB"
                  strokeWidth="2.2"
                  className="fiber-comet"
                />
                <path
                  d="M 185 110 C 315 110, 385 110, 472 110"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  opacity="0.8"
                />
                <path
                  d="M 185 110 C 315 110, 385 110, 472 110"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  className="fiber-comet fiber-d1"
                />
                <path
                  d="M 190 165 C 325 165, 380 110, 472 110"
                  fill="none"
                  stroke="#93C5FD"
                  strokeWidth="1.5"
                  opacity="0.8"
                />
                <path
                  d="M 190 165 C 325 165, 380 110, 472 110"
                  fill="none"
                  stroke="#BAE6FD"
                  strokeWidth="2.2"
                  className="fiber-comet fiber-d2"
                />
                <path
                  d="M 528 110 C 625 110, 675 55, 792 55"
                  fill="none"
                  stroke="#FDBA74"
                  strokeWidth="1.5"
                  opacity="0.82"
                />
                <path
                  d="M 528 110 C 625 110, 675 55, 792 55"
                  fill="none"
                  stroke="#FEF08A"
                  strokeWidth="2.2"
                  className="fiber-comet fiber-d3"
                />
                <path
                  d="M 528 110 C 625 110, 675 110, 792 110"
                  fill="none"
                  stroke="#F472B6"
                  strokeWidth="1.5"
                  opacity="0.82"
                />
                <path
                  d="M 528 110 C 625 110, 675 110, 792 110"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  className="fiber-comet fiber-d4"
                />
                <path
                  d="M 528 110 C 625 110, 675 165, 792 165"
                  fill="none"
                  stroke="#93C5FD"
                  strokeWidth="1.5"
                  opacity="0.82"
                />
                <path
                  d="M 528 110 C 625 110, 675 165, 792 165"
                  fill="none"
                  stroke="#E0F2FE"
                  strokeWidth="2.2"
                  className="fiber-comet fiber-d5"
                />
              </svg>

              <div className="lp-fiber-grid">
                <div className="lp-fiber-left">
                  <div className="hero-glass-card lp-fiber-prov">
                    <ProviderIcon provider="Anthropic" size={16} />
                    <span>Anthropic</span>
                  </div>
                  <div className="hero-glass-card lp-fiber-prov">
                    <ProviderIcon provider="OpenAI" size={16} />
                    <span>OpenAI</span>
                  </div>
                  <div className="hero-glass-card lp-fiber-prov">
                    <ProviderIcon provider="Gemini" size={16} />
                    <span>Gemini</span>
                  </div>
                </div>

                <div className="lp-fiber-center">
                  <div className="lp-fiber-hub">
                    <Logo size={32} />
                  </div>
                  <span className="lp-fiber-hub-label">● Anycast Edge · {ms(edgeMs)} P99</span>
                </div>

                <div className="lp-fiber-right">
                  {heroCombos.map((combo) => (
                    <Link key={combo.id} href="/combos" className="hero-glass-card lp-fiber-combo">
                      <span>{combo.name}</span>
                      <span className="lp-fiber-disc">-{pct(combo.avgDiscountPct, 1)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <div className="lp-hero-bar" role="region" aria-label="Gateway summary metrics">
              <div className="lp-hero-stat">
                <p className="lp-hero-stat-val">{usd(monthlyPlanUsd, 0)}</p>
                <p className="lp-hero-stat-lbl">Monthly Plan</p>
              </div>
              <div className="lp-hero-stat">
                <p className="lp-hero-stat-val">{catalogModelCount}</p>
                <p className="lp-hero-stat-lbl">Models Routable</p>
              </div>
              <div className="lp-hero-stat">
                <p className="lp-hero-stat-val">-{pct(maxDiscount, 0)}</p>
                <p className="lp-hero-stat-lbl">Max Pool Discount</p>
              </div>
              <div className="lp-hero-stat">
                <p className="lp-hero-stat-val">{ms(statusHeadline.globalP99Ms)}</p>
                <p className="lp-hero-stat-lbl">P99 Edge Overhead</p>
              </div>
            </div>

            <p className="lp-hero-marquee">
              {providers.map((provider) => provider.name).join(" · ")}
            </p>
          </div>
        </section>

        {/* Home Arbitrage Estimator + Live Orderbook Preview */}
        <section className="lp-two-col" aria-label="Marketplace arbitrage and live orderbook">
          <RateEstimator models={models} />
          <Orderbook models={models} />
        </section>

        {/* Home Technical FAQ */}
        <section className="lp-faq-wrap" id="faq" aria-labelledby="faq-title">
          <p className="lp-faq-eyebrow">TECHNICAL FAQ</p>
          <h2 className="lp-faq-title" id="faq-title">
            Billing, cache, retention &amp; payouts, answered.
          </h2>
          <FaqAccordion />
        </section>

        {/* 620-Beam 3D Hyperdrive Warp Tunnel */}
        <WarpFooterBanner />
      </main>

      <SiteFooter />
    </>
  );
}
