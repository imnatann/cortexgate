import * as seo from "@/lib/seo";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import styles from "./about.module.css";

export const metadata = seo.pageMetadata({
  title: "About CortexGate: pooled inference",
  description:
    "CortexGate pools publisher inference capacity behind one endpoint, bills per token with no subscription, and routes server-side with deterministic failover.",
  path: "/about",
});

const STEPS = [
  {
    title: "Pooled publisher capacity.",
    body: "A request enters the nearest anycast edge and is matched to a publisher node that holds the requested model with a warm cache and spare throughput. Publishers are independent operators, and the pool is the sum of their listed capacity.",
  },
  {
    title: "Server-side combos with deterministic failover.",
    body: "A combo names an ordered set of models. The router walks that order when a target times out or returns an upstream error, and each target is tried in the order you defined. Nothing is reordered by a hidden score.",
  },
  {
    title: "Sticky prompt caching.",
    body: "Identical prompt prefixes stay on the same publisher node while the prefix is warm. That lowers latency and reduces the input tokens you are billed for on repeat calls.",
  },
];

export default function AboutPage() {
  return (
    <>
      <SiteHeader active="/about" />

      <main id="main">
        <div className="container">
          <div className={styles.doc}>
            <header className="section">
              <div className="stack">
                <span className="eyebrow">About</span>
                <h1 className="h1 lp-hero-title">Pooled inference behind one endpoint</h1>
                <p className="lede">
                  CortexGate sells pooled frontier model capacity as a metered API. You fund
                  credits, send requests to one endpoint, and settle per token. Every figure on
                  this site is illustrative; nothing here is a live service.
                </p>
              </div>
            </header>

            <section className={styles.block} aria-labelledby="product">
              <h2 className="h2" id="product">
                What the product is
              </h2>
              <p className={styles.prose}>
                Independent publishers list spare GPU capacity. CortexGate meters that capacity
                and resells it per token behind one endpoint compatible with the OpenAI, Anthropic
                and Responses surfaces, so a single key and base URL reach every pooled model.
                There is no subscription, no monthly minimum and no seat count. You fund credits
                once, and each request draws its exact token cost from that balance.
              </p>
            </section>

            <section className={styles.block} aria-labelledby="routing">
              <h2 className="h2" id="routing">
                How routing works
              </h2>
              <ol className={styles.steps}>
                {STEPS.map((step) => (
                  <li key={step.title}>
                    <p className={styles.prose}>
                      <strong>{step.title}</strong> {step.body}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section className={styles.block} aria-labelledby="who">
              <h2 className="h2" id="who">
                Who runs it
              </h2>
              <p className={styles.prose}>
                CortexGate is a concept interface published by CortexGate Protocol Inc. The
                console, the gateway and the pages on this site are a design artefact, not a live
                service.
              </p>
            </section>

            <div className={styles.foot}>
              <Link href="/contact" className="btn btn-solid">
                Contact
              </Link>
              <Link href="/docs" className="btn btn-outline">
                Read the docs
              </Link>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
