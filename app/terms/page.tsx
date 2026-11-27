import * as seo from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import styles from "../legal.module.css";

export const metadata = seo.pageMetadata({
  title: "Terms of service for the gateway",
  description:
    "Terms for the CortexGate gateway: prepaid credits, per-token settlement, USDC and card rails, refunds, acceptable use, and liability.",
  path: "/terms",
});

interface Clause {
  id: string;
  title: string;
  body: ReactNode;
}

const CLAUSES: Clause[] = [
  {
    id: "agreement",
    title: "Agreement",
    body: (
      <>
        <p>
          These terms govern your use of the CortexGate gateway API, the console, and this website.
          By creating an account, funding credits, or sending a request with an API key, you accept
          them. If you use CortexGate for an organization, you confirm you can bind that
          organization to these terms.
        </p>
        <p>
          Where a signed order form or data processing agreement conflicts with this page, the
          signed document wins for that account.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and keys",
    body: (
      <>
        <p>
          You need an account to hold credits and a key to send requests. Keys begin with{" "}
          <code className={styles.code}>sk-cg-</code> and are shown in full once, at creation.
        </p>
        <ul>
          <li>You are responsible for every request sent with your keys.</li>
          <li>
            Rotate a key immediately if it leaks. Revocation takes effect at the next request,
            within the edge cache window of a few seconds.
          </li>
          <li>
            One account per legal entity. Sharing an account across unrelated entities needs
            written approval.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "credits",
    title: "Credits and billing",
    body: (
      <>
        <p>
          CortexGate is prepaid. There is no subscription, no monthly minimum, and no automatic
          renewal. You buy credits in advance with a card or with USDC on Solana or Base, and
          requests draw down that balance.
        </p>
        <p>
          Each request settles per token: input tokens and output tokens are priced separately at
          the pool rate of the model that answered. A platform fee is included in the rate you see
          in the console, and the remainder is credited to the publisher node that served the
          request. The response header{" "}
          <code className={styles.code}>x-cortexgate-cost-usd</code> states the charge for that
          request, and the same figure appears in your ledger.
        </p>
        <p>
          Credits are a prepayment for services. They are not a deposit, do not earn interest, and
          cannot be withdrawn as cash or transferred to another account.
        </p>
      </>
    ),
  },
  {
    id: "rates",
    title: "Rates and price changes",
    body: (
      <>
        <p>
          Pool rates move with publisher supply. The rate applied to a request is the rate shown for
          that model when the request is accepted; a later change does not reprice a completed
          request.
        </p>
        <p>
          We publish current rates in the model orderbook. We may change rates, fees, or the credit
          packs on offer at any time, and we post material changes before they take effect.
        </p>
      </>
    ),
  },
  {
    id: "refunds",
    title: "Refunds",
    body: (
      <>
        <p>
          Unused credits are refundable. Credits already consumed by requests are not. The{" "}
          <Link href="/refund-policy" className={styles.link}>
            refund policy
          </Link>{" "}
          sets the window, the rails we refund to, and the steps to request one.
        </p>
        <p>
          The $2 starter grant is promotional credit. It is not refundable and is spent before any
          purchased credit.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>You may not use the gateway to:</p>
        <ul>
          <li>Break the law, infringe rights, or produce content that is illegal where you operate.</li>
          <li>
            Attack the service: probing for keys, flooding the edge, or working around a spend cap
            or route allowlist.
          </li>
          <li>
            Resell raw capacity outside the publisher program, or present pooled output as your own
            model without disclosure to your users.
          </li>
          <li>
            Send content that violates the terms of the upstream model provider, including attempts
            to strip safety behavior from a model.
          </li>
          <li>
            Use the gateway for high-risk decisions about people (credit, employment, housing,
            medical care) without human review and the disclosures the law requires.
          </li>
        </ul>
        <p>
          We may suspend a key or an account that breaks these rules. Where a suspension is not
          urgent, we tell you why and give you a chance to fix it.
        </p>
      </>
    ),
  },
  {
    id: "publishers",
    title: "Publishers",
    body: (
      <>
        <p>
          Contributors of capacity agree to serve requests with the model they registered, keep
          their nodes reachable, and honour the zero-retention flag. A node that returns altered
          output or retains prompt bodies is removed from the pool.
        </p>
        <p>
          Publisher earnings accrue per served token and settle to the payout address on file.
          Payouts are subject to the same prohibition on unlawful use, and we may withhold a payout
          that is under dispute while we investigate.
        </p>
      </>
    ),
  },
  {
    id: "data",
    title: "Data and retention",
    body: (
      <>
        <p>
          With zero retention enabled on a key, prompt and completion bodies are held in volatile
          memory only and are zeroed when the response closes. We keep request metadata for billing,
          routing, and abuse review. The{" "}
          <Link href="/privacy" className={styles.link}>
            privacy policy
          </Link>{" "}
          lists each record and its retention period.
        </p>
        <p>
          You are the controller of the content you send. You need a lawful basis for personal data
          in a prompt, and you may not send data you have no right to process.
        </p>
      </>
    ),
  },
  {
    id: "availability",
    title: "Availability and liability",
    body: (
      <>
        <p>
          The gateway is provided as is. Uptime figures on the{" "}
          <Link href="/status" className={styles.link}>
            status page
          </Link>{" "}
          are historical measurements, not a warranty or a service level commitment. Model output can
          be wrong, and you are responsible for reviewing it before you rely on it.
        </p>
        <p>
          To the extent the law allows, CortexGate is not liable for indirect, incidental, special,
          or consequential damages, or for lost profits, revenue, or data. Our total liability for a
          claim is capped at the amount you paid for the service in the three months before the
          claim arose.
        </p>
        <p>
          Nothing here limits liability that cannot be limited by law, including liability for
          fraud or for death and personal injury caused by negligence.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Termination and changes",
    body: (
      <>
        <p>
          You can stop using the service at any time and request a refund of unused credits. We can
          suspend or close an account for a material breach, for non-payment, or where the law
          requires it. On closure, unused credits are handled under the refund policy.
        </p>
        <p>
          We may update these terms. A material change is announced in the console at least 14 days
          before it takes effect, and continuing to use the service after that date accepts the new
          version.
        </p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <>
      <SiteHeader active="/terms" />

      <main id="main">
        <div className="container">
          <div className={`${styles.page} ${styles.layout}`}>
            <header className={styles.head}>
              <span className="eyebrow">Legal</span>
              <h1 className={styles.title}>Terms of service</h1>
              <p className={styles.lede}>
                The agreement for using the CortexGate gateway. Prepaid credits, per-token
                settlement, and no subscription sit at the center of it.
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
                  Questions about these terms go to{" "}
                  <a href="mailto:support@cortexgate.ai" className={styles.link}>
                    support@cortexgate.ai
                  </a>
                  .
                </p>
                <div className={styles.footLinks}>
                  <Link href="/privacy" className={styles.link}>
                    Privacy policy
                  </Link>
                  <Link href="/refund-policy" className={styles.link}>
                    Refund policy
                  </Link>
                  <Link href="/docs" className={styles.link}>
                    Documentation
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
