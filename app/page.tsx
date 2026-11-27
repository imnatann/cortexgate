import Link from "next/link";
import * as seo from "@/lib/seo";
import { HeroStage } from "@/components/hero/HeroStage";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import PlaygroundConsole from "@/components/landing/PlaygroundConsole";
import RoutingDiagram from "@/components/landing/RoutingDiagram";
import CodeCard from "@/components/landing/CodeCard";
import RateEstimator from "@/components/landing/RateEstimator";
import Orderbook from "@/components/landing/Orderbook";
import EdgeLedger from "@/components/landing/EdgeLedger";
import PolicyToggles from "@/components/landing/PolicyToggles";
import TopUpEstimator from "@/components/landing/TopUpEstimator";
import FaqAccordion from "@/components/landing/FaqAccordion";
import WarpButton from "@/components/landing/WarpButton";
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
  const { combos, models, pops, providers, traces, policyRows } = await getConsoleData();
  const modelById = Object.fromEntries(models.map((model) => [model.id, model]));
  const maxDiscount = models.length
    ? Math.max(...models.map((model) => model.discount))
    : 0;
  const edgePop = pops.find((pop) => pop.code === "SGP-01") ?? pops[0];
  const edgeBadge = { pop: edgePop?.code ?? "", ms: edgePop?.p99Ms ?? 0 };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <SiteHeader active="/" />

      <main id="main">
        <HeroStage>
          <div className="lp-hero">
            <p className="lp-hero-kicker">
              <span>Pooled inference marketplace</span>
              <span className="lp-hero-sep" aria-hidden="true" />
              <span>No subscriptions</span>
              <span className="lp-hero-sep" aria-hidden="true" />
              <span>Pay as you go</span>
            </p>

            <h1 className="h1 lp-hero-title">One gateway. Every frontier model.</h1>

            <p className="lp-hero-sub">
              Pool verified publisher capacity behind one OpenAI, Anthropic and Responses-compatible
              endpoint. Top up in USDC or card, pay only for tokens, and route through server-side
              combos at pool rates up to {pct(maxDiscount, 0)} below list.
            </p>

            <div className="lp-hero-actions">
              <Link href="/auth" className="btn btn-solid">
                Claim {usd(starterGrantUsd, 0)} free credit
                <span aria-hidden="true">→</span>
              </Link>
              <Link href="/playground" className="btn btn-outline">
                Live playground
              </Link>
              <WarpButton />
            </div>

            <ul className="lp-hero-metrics" aria-label="Gateway metrics">
              <li>
                <span className="lp-hero-metric-value">{usd(monthlyPlanUsd, 0)}</span>
                <span className="lp-hero-metric-label">Monthly plan</span>
              </li>
              <li>
                <span className="lp-hero-metric-value">{catalogModelCount}</span>
                <span className="lp-hero-metric-label">Models routable</span>
              </li>
              <li>
                <span className="lp-hero-metric-value">-{pct(maxDiscount, 0)}</span>
                <span className="lp-hero-metric-label">Max pool discount</span>
              </li>
              <li>
                <span className="lp-hero-metric-value">
                  {ms(statusHeadline.globalP99Ms)}
                </span>
                <span className="lp-hero-metric-label">P99 edge overhead</span>
              </li>
            </ul>
          </div>
        </HeroStage>

        <section className="lp-band" aria-label="Model families available through the pool">
          <div className="container">
            <span className="lp-band-note">
              Pooled inference liquidity across frontier model families. OpenAI, Anthropic and
              Responses compatible.
            </span>
            <div className="lp-band-row">
              {providers.map((provider) => (
                <span className="lp-band-item" key={provider.id}>
                  {provider.name}
                </span>
              ))}
            </div>
          </div>
        </section>

        <PlaygroundConsole combos={combos} models={models} edgeBadge={edgeBadge} />

        <section className="section lp-bento-section" aria-labelledby="architecture-title">
          <div className="container">
            <div className="lp-bento-head">
              <div>
                <span className="eyebrow">Institutional inference architecture</span>
                <h2 className="h2" id="architecture-title">
                  Zero downtime, lowest latency, and instant model liquidity.
                </h2>
              </div>
              <p className="lp-bento-lede">
                Every request crosses the same path: an anycast edge hop, a route decision, a pool
                node, and a metered settlement. The controls below run that path in your browser;{" "}
                <Link href="/dashboard">open the gateway overview</Link> to read the same figures
                per combo, or read <Link href="/about">who runs CortexGate</Link>.
              </p>
            </div>

            <div className="lp-bento-grid">
              <RoutingDiagram combos={combos} modelById={modelById} edgeBadge={edgeBadge} />
              <CodeCard />
              <RateEstimator models={models} />
              <Orderbook models={models} />
              <EdgeLedger pops={pops} traces={traces} edgeBadge={edgeBadge} />
              <PolicyToggles policies={policyRows} />
            </div>
          </div>
        </section>

        <section className="section lp-credits" id="credits" aria-labelledby="credits-title">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">No subscriptions, pure pay-as-you-go</span>
                <h2 className="h2" id="credits-title">
                  Zero monthly fees. Top up credits and pay strictly per token.
                </h2>
              </div>
              <Link href="/publisher" className="btn btn-outline">
                Publish capacity and earn
              </Link>
            </div>

            <div className="lp-credits-grid">
              <TopUpEstimator modelById={modelById} />

              <div className="lp-combos">
                <div className="lp-combos-head">
                  <span className="eyebrow">Custom consumer combos</span>
                  <span className="lp-combos-note">
                    {combos.length} published routes, each with an ordered fallback chain.
                  </span>
                </div>

                <div className="lp-combo-list">
                  {combos.map((combo) => (
                    <Link key={combo.id} href="/combos" className="lp-combo">
                      <span className="lp-combo-top">
                        <span className="lp-combo-slug">{combo.slug}</span>
                        <span className="badge lp-discount">-{pct(combo.avgDiscountPct)} avg</span>
                      </span>
                      <span className="lp-combo-name">{combo.name}</span>
                      <span className="lp-combo-chain">
                        {combo.steps.map((step) => (
                          <span className="lp-combo-step" key={step.modelId}>
                            <span className="lp-combo-role">{step.role}</span>
                            <span>{modelById[step.modelId]?.name ?? step.modelId}</span>
                          </span>
                        ))}
                      </span>
                      <span className="lp-combo-meta">
                        <span>{pct(combo.cacheHitPct)} cache hit</span>
                        <span>{ms(combo.avgTtftMs)} average TTFT</span>
                      </span>
                    </Link>
                  ))}
                </div>

                <Link href="/combos" className="btn btn-outline lp-combos-cta">
                  Create your first combo
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="section lp-faq-section" id="faq" aria-labelledby="faq-title">
          <div className="container">
            <div className="lp-faq-layout">
              <div className="lp-faq-intro">
                <span className="eyebrow">Technical FAQ</span>
                <h2 className="h2" id="faq-title">
                  Billing, cache, retention and payouts, answered.
                </h2>
                <p className="lede">
                  The questions that decide whether a gateway can carry production traffic. Each
                  answer is the policy the edge proxy enforces per request.
                </p>
                <Link href="/docs" className="btn btn-outline">
                  Read the API docs
                </Link>
              </div>

              <FaqAccordion />
            </div>

            <div className="lp-cta">
              <div>
                <span className="eyebrow">Open an account</span>
                <h2 className="h2 lp-cta-title">
                  Zero subscriptions. Top up {usd(5, 0)} in USDC or card and route across{" "}
                  {catalogModelCount} frontier models.
                </h2>
              </div>
              <div className="lp-cta-actions">
                <Link href="/auth" className="btn btn-solid">
                  Claim {usd(starterGrantUsd, 0)} free credit
                </Link>
                <Link href="/docs" className="btn btn-outline">
                  View API docs
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
