import * as seo from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import CookieSettingsButton from "@/components/site/CookieSettingsButton";
import styles from "../legal.module.css";

export const metadata = seo.pageMetadata({
  title: "Privacy policy and retention windows",
  description:
    "What CortexGate collects, what zero retention excludes, how long each record is kept, and how to exercise your data rights.",
  path: "/privacy",
});

interface Clause {
  id: string;
  title: string;
  body: ReactNode;
}

const CLAUSES: Clause[] = [
  {
    id: "scope",
    title: "Scope",
    body: (
      <p>
        This policy covers the gateway API, the console, and this website. It names each record we
        keep, why we keep it, and when it is deleted. It does not cover an upstream model provider
        acting under its own terms, or a publisher node you operate yourself.
      </p>
    ),
  },
  {
    id: "collected",
    title: "What we collect",
    body: (
      <>
        <ul>
          <li>
            <strong>Account data.</strong> Email address, sign-in method, and the workspace name you
            set.
          </li>
          <li>
            <strong>Key data.</strong> Key prefix, name, route allowlist, spend cap, and creation
            date. The full key is never stored after the creation screen.
          </li>
          <li>
            <strong>Request metadata.</strong> Model id, token counts, cost, latency, PoP code, node
            id, status code, and failover events.
          </li>
          <li>
            <strong>Billing records.</strong> Top-ups, rail, transaction hash, and settlement lines.
          </li>
          <li>
            <strong>Support messages.</strong> What you write to us, and the reply.
          </li>
        </ul>
        <p>
          With zero retention on, prompt and completion bodies are not collected. They exist in
          volatile memory while a request is in flight and are zeroed when it closes.
        </p>
      </>
    ),
  },
  {
    id: "not-collected",
    title: "What we do not collect",
    body: (
      <>
        <ul>
          <li>Prompt or completion bodies from a key with zero retention enabled.</li>
          <li>Third-party analytics, advertising identifiers, or session recording on this site.</li>
          <li>Contact lists or address books from your device.</li>
          <li>Payment card numbers. The card rail is handled by a payment processor.</li>
        </ul>
        <p>
          The console keeps one preference in your browser: the theme you selected, stored under{" "}
          <code className={styles.code}>cortexgate_theme</code>. It never leaves your device.
        </p>
      </>
    ),
  },
  {
    id: "why",
    title: "Why we process it",
    body: (
      <>
        <ul>
          <li>To serve requests, route around a failing node, and report usage.</li>
          <li>To bill credits, settle publisher payouts, and meet accounting duties.</li>
          <li>To detect abuse, key leaks, and attempts to bypass a spend cap.</li>
          <li>To answer a support message and fix the fault it describes.</li>
        </ul>
        <p>
          We do not train a model on your requests, and we do not sell data. Processing rests on the
          contract with you, on our legal obligations for billing records, and on our legitimate
          interest in keeping the service secure.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "Retention",
    body: (
      <>
        <p>Each record has one retention period, measured from the event it describes.</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="cg-visually-hidden">
              Record types and retention periods.
            </caption>
            <thead>
              <tr>
                <th scope="col">Record</th>
                <th scope="col">Kept for</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Prompt and completion bodies</td>
                <td>Not stored when zero retention is on</td>
              </tr>
              <tr>
                <td>Request metadata</td>
                <td>30 days</td>
              </tr>
              <tr>
                <td>Billing ledger and settlement lines</td>
                <td>7 years, as accounting records</td>
              </tr>
              <tr>
                <td>Account data</td>
                <td>Life of the account, then 90 days</td>
              </tr>
              <tr>
                <td>Support threads</td>
                <td>24 months</td>
              </tr>
              <tr>
                <td>Security and abuse logs</td>
                <td>12 months</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Deleting an account removes account and key data at once. Billing records stay for the
          period above because tax rules require them.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Who receives data",
    body: (
      <>
        <ul>
          <li>
            <strong>Publisher nodes.</strong> A node receives the request it serves. Under zero
            retention it may not write that request to disk.
          </li>
          <li>
            <strong>Payment and payout processors.</strong> They receive the amount, the rail, and
            the reference, not your prompts.
          </li>
          <li>
            <strong>Infrastructure providers.</strong> Hosting and email delivery for the console,
            under processing terms.
          </li>
          <li>
            <strong>Authorities.</strong> Only where a valid legal order requires disclosure, and we
            tell you when we are allowed to.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <>
        <p>
          Traffic arrives over TLS 1.3. The edge proxy is stateless, holds request bodies in
          volatile memory only, and zeroes them when the response closes. A SHA-256 attestation over
          the running edge image and its memory policy is published on the{" "}
          <Link href="/status" className={styles.link}>
            status page
          </Link>{" "}
          and recomputed every 60 seconds.
        </p>
        <p>
          No system is perfectly secure. If a breach affects your account data, we notify you
          without undue delay and describe what was exposed.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and local storage",
    body: (
      <>
        <p>
          CortexGate uses first-party cookies only. There are no third-party advertising networks,
          cross-site pixels, or analytics brokers on any marketing or console route.
        </p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Cookie name</th>
                <th>Category</th>
                <th>Purpose &amp; lifetime</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>cg_session</code></td>
                <td>Essential (HTTP-only)</td>
                <td>Signed operator authentication token for console routes (7 days)</td>
              </tr>
              <tr>
                <td><code>cg_consent</code></td>
                <td>Essential</td>
                <td>Stores your cookie preference decision (1 year)</td>
              </tr>
              <tr>
                <td><code>cortexgate_theme</code></td>
                <td>Preference</td>
                <td>Remembers your chosen UI theme across page loads (1 year)</td>
              </tr>
              <tr>
                <td><code>cg_sidebar</code></td>
                <td>Preference</td>
                <td>Remembers console navigation rail expand or collapse state (1 year)</td>
              </tr>
              <tr>
                <td><code>cg_range</code></td>
                <td>Preference</td>
                <td>Remembers default console chart timeframe such as 24h, 7d, or 30d (1 year)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          You can update your preference anytime:{" "}
          <CookieSettingsButton label="Open cookie preferences" />.
        </p>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>
          You can ask for a copy of your account data, correct it, export it, or delete it. If you
          are in the EU or UK, you also have the right to object to processing and to lodge a
          complaint with your local authority.
        </p>
        <p>
          Send a request from the account email to{" "}
          <a href="mailto:privacy@cortexgate.ai" className={styles.link}>
            privacy@cortexgate.ai
          </a>
          . We answer within 30 days. A deletion request cannot remove a billing record that the law
          requires us to keep, and we say so in the reply.
        </p>
      </>
    ),
  },
  {
    id: "transfers",
    title: "International transfers",
    body: (
      <p>
        Requests are served from the nearest PoP, so a prompt can leave the region you send it from.
        You can pin traffic to a region with a route rule. Where data leaves the EU, transfers rely
        on standard contractual clauses with the receiving party.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <>
        <p>
          A material change to this policy is announced in the console at least 14 days before it
          takes effect. The effective date at the top of this page always reflects the version in
          force.
        </p>
        <p>
          The data controller is the CortexGate entity named on your invoice. Write to{" "}
          <a href="mailto:privacy@cortexgate.ai" className={styles.link}>
            privacy@cortexgate.ai
          </a>{" "}
          for any question this page does not answer.
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader active="/privacy" />

      <main id="main">
        <div className="container">
          <div className={`${styles.page} ${styles.layout}`}>
            <header className={styles.head}>
              <span className="eyebrow">Legal</span>
              <h1 className={styles.title}>Privacy policy</h1>
              <p className={styles.lede}>
                The gateway is built to hold as little as possible. This page lists what remains,
                why it remains, and when each record is deleted.
              </p>
              <p className={styles.meta}>
                <span>Effective 1 November 2026</span>
                <span>Version 3</span>
              </p>
            </header>

            <nav className={styles.toc} aria-label="Contents">
              <p className={styles.tocTitle}>Contents</p>
              <ol className={styles.tocList}>
                {CLAUSES.map((clause) => (
                  <li key={clause.id}>
                    <Link href={`#${clause.id}`}>{clause.title}</Link>
                  </li>
                ))}
              </ol>
            </nav>

            <article className={styles.body}>
              {CLAUSES.map((clause, index) => (
                <section className={styles.section} id={clause.id} key={clause.id}>
                  <div className={styles.sectionHead}>
                    <span className={styles.sectionNumber} aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h2>{clause.title}</h2>
                  </div>
                  {clause.body}
                </section>
              ))}

              <div className={styles.foot}>
                <p>
                  CortexGate is a concept interface.
                </p>
                <div className={styles.footLinks}>
                  <Link href="/terms" className={styles.link}>
                    Terms of service
                  </Link>
                  <Link href="/refund-policy" className={styles.link}>
                    Refund policy
                  </Link>
                  <Link href="/status" className={styles.link}>
                    Edge status
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
