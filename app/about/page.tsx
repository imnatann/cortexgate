import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import {
  catalogModelCount,
  monthlyPlanUsd,
  starterGrantUsd,
} from "@/lib/data";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "About · CortexGate",
  description:
    "How CortexGate clears pooled frontier LLM capacity over a single OpenAI-compatible gateway.",
};

const PILLARS = [
  {
    code: "01 / TRANSPARENCY",
    title: "Never downgraded.",
    body: "Every routed upstream node is cryptographically benchmarked at dispatch time with 0% silent quantization and verified JSON tool parity.",
  },
  {
    code: "02 / PRIVACY",
    title: "RAM-only edge proxy.",
    body: "Prompts and completions stream solely through volatile edge memory across 38 PoPs and never touch persistent disk storage.",
  },
  {
    code: "03 / SETTLEMENT",
    title: "Per-token metering.",
    body: "No recurring seat minimums or locked subscriptions. Prepaid credits settle exact input, cached, and output tokens per trace.",
  },
] as const;

export default function AboutPage() {
  return (
    <>
      <SiteHeader active="/about" />
      <main id="main">
        <section className={`page-header-aura ${styles.hero}`}>
          <SilkCanvas />
          <div className="container">
            <div className={styles.heroInner}>
              <span className={styles.routeCrumb}>Route /About · Clearinghouse Architecture</span>
              <h1 className={styles.heroTitle}>
                An institutional clearinghouse for{" "}
                <span className="text-luminous-blue">AI inference liquidity.</span>
              </h1>
              <p className={styles.heroLede}>
                CortexGate aggregates frontier model subscriptions and unused publisher quotas behind a
                single drop-in endpoint, routing live demand to the lowest-latency verified supplier
                in real time.
              </p>
              <div className={styles.heroActions}>
                <Link href="/auth" className="btn btn-solid">
                  Claim ${starterGrantUsd} free credit →
                </Link>
                <Link href="/models" className="btn btn-outline">
                  Inspect {catalogModelCount} live orderbook markets
                </Link>
              </div>
            </div>
          </div>
        </section>

        <div className={`container ${styles.bodySection}`}>
          <section className={styles.pillarsGrid} aria-label="Core clearinghouse guarantees">
            {PILLARS.map((pillar) => (
              <article key={pillar.code} className={`cg-card ${styles.pillarCard}`}>
                <span className={styles.pillarCode}>{pillar.code}</span>
                <h2 className={styles.pillarTitle}>{pillar.title}</h2>
                <p className={styles.pillarBody}>{pillar.body}</p>
              </article>
            ))}
          </section>

          <div className={styles.splitGrid}>
            <section className={`cg-card ${styles.proseCard}`} aria-labelledby="how-cleared">
              <h2 id="how-cleared">How pooled supply becomes a single gateway</h2>
              <p>
                Publishers connect verified tier-5 seats and reserved capacity into CortexGate nodes.
                Each request submitted to <code className="mono">/v1/chat/completions</code> passes
                through sticky prompt-prefix matching and real-time latency arbitrage before landing on
                an active upstream supplier.
              </p>
              <p>
                If an upstream supplier throws <code className="mono">429</code>, stalls past its
                TTFT budget, or drifts in accuracy, the routing engine fails over mid-flight inside
                your combo fallback chain while billing a single prepaid wallet.
              </p>
              <div className={styles.linkStrip}>
                <Link href="/combos" className="btn btn-outline">
                  Open Routing Studio
                </Link>
                <Link href="/docs" className="btn btn-outline">
                  Read API Quickstart
                </Link>
                <Link href="/publisher" className="btn btn-outline">
                  Become a Publisher
                </Link>
              </div>
            </section>

            <aside className={`cg-card ${styles.factCard}`} aria-label="Gateway specifications">
              <span className={styles.pillarCode}>Exchange Tape</span>
              <dl className={styles.factList}>
                <div className={styles.factRow}>
                  <dt className={styles.factLabel}>Indexed models</dt>
                  <dd className={styles.factVal}>{catalogModelCount} frontier SKUs</dd>
                </div>
                <div className={styles.factRow}>
                  <dt className={styles.factLabel}>Monthly seat fee</dt>
                  <dd className={styles.factVal}>${monthlyPlanUsd} forever</dd>
                </div>
                <div className={styles.factRow}>
                  <dt className={styles.factLabel}>Starter credit</dt>
                  <dd className={styles.factVal}>${starterGrantUsd} zero-card</dd>
                </div>
                <div className={styles.factRow}>
                  <dt className={styles.factLabel}>Anycast PoPs</dt>
                  <dd className={styles.factVal}>38 global regions</dd>
                </div>
                <div className={styles.factRow}>
                  <dt className={styles.factLabel}>Proxy P99 overhead</dt>
                  <dd className={styles.factVal}>3.8 ms verified</dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
