import * as seo from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import styles from "../legal.module.css";

export const metadata = seo.pageMetadata({
  title: "Refund policy for prepaid credits",
  description:
    "Unused CortexGate credits are refundable within 30 days. How to request one, which rail it returns to, and what is excluded.",
  path: "/refund-policy",
});

interface Clause {
  id: string;
  title: string;
  body: ReactNode;
}

const CLAUSES: Clause[] = [
  {
    id: "summary",
    title: "Summary",
    body: (
      <>
        <p>
          Credits you bought and did not spend are refundable for 30 days after the top-up. Credits
          already consumed by a request are not refundable, because the tokens were served and the
          publisher was paid.
        </p>
        <p>
          There is no subscription to cancel. A card is charged only when you buy credits, and USDC
          is charged only when you send a top-up transaction.
        </p>
      </>
    ),
  },
  {
    id: "how-credits-work",
    title: "How credits work",
    body: (
      <>
        <ul>
          <li>Credits are bought in advance and drawn down per request, per token.</li>
          <li>Each top-up keeps its own purchase date, so a refund is calculated per top-up, not on the total balance.</li>
          <li>The $2 starter grant is spent before purchased credit and is not refundable.</li>
          <li>Credits do not expire while the account is open.</li>
        </ul>
      </>
    ),
  },
  {
    id: "eligibility",
    title: "What is eligible",
    body: (
      <>
        <p>A refund is available when all of these are true:</p>
        <ul>
          <li>The request arrives within 30 days of the top-up it concerns.</li>
          <li>The credit from that top-up is still unspent.</li>
          <li>The account is in good standing, with no open abuse investigation.</li>
        </ul>
        <p>
          Where part of a top-up is spent, the unspent remainder is refundable and the spent part is
          not. The ledger in the{" "}
          <Link href="/wallet" className={styles.link}>
            credits wallet
          </Link>{" "}
          shows the split per top-up, so the refundable figure is visible before you ask.
        </p>
      </>
    ),
  },
  {
    id: "not-refundable",
    title: "What is not refundable",
    body: (
      <>
        <ul>
          <li>Credits spent on requests that returned tokens.</li>
          <li>The $2 starter grant, and any promotional credit with an expiry date.</li>
          <li>Publisher payouts already swept to a wallet address.</li>
          <li>Accounts closed for a breach of the acceptable use rules in the terms.</li>
        </ul>
        <p>
          A request that fails before an upstream node returns any token is not charged, so there is
          nothing to refund. If a charge appears for such a request, report it and we reverse it.
        </p>
      </>
    ),
  },
  {
    id: "how-to-request",
    title: "How to request a refund",
    body: (
      <>
        <p>Two ways to start one:</p>
        <ul>
          <li>
            Open the credits wallet and find the top-up in the ledger. Note its reference, which
            starts with <code className={styles.code}>set_</code>.
          </li>
          <li>
            Write to{" "}
            <a href="mailto:billing@cortexgate.ai" className={styles.link}>
              billing@cortexgate.ai
            </a>{" "}
            from the account email with the top-up reference.
          </li>
        </ul>
        <p>We confirm the unspent amount within 5 business days and start the refund.</p>
        <p>
          The refund returns to the rail that funded it. A card refund takes 5 to 10 business days
          after we approve it. A USDC refund is sent to the address that funded the top-up, net of
          the network fee, and the transaction hash appears in the ledger.
        </p>
      </>
    ),
  },
  {
    id: "chargebacks",
    title: "Chargebacks and disputes",
    body: (
      <>
        <p>
          Write to us before you open a card dispute. A chargeback freezes the balance while the
          card network reviews it, which stops requests on every key in the account.
        </p>
        <p>
          If a dispute is resolved in your favor, we restore the credit and the account. If it is
          resolved against you, the disputed amount and the network fee are deducted from the
          balance.
        </p>
      </>
    ),
  },
  {
    id: "errors",
    title: "Billing errors",
    body: (
      <p>
        Tell us about a wrong charge within 60 days of the ledger date. We compare the request
        metadata with the settlement line, correct any mismatch, and credit the difference. Metadata
        for requests older than 30 days is gone, so a claim about a very old request is settled from
        the ledger total alone.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <>
        <p>
          A change to this policy applies to top-ups made after its effective date, not to credit
          you already hold. We announce a material change in the console at least 14 days before it
          takes effect.
        </p>
        <p>
          This policy sits under the{" "}
          <Link href="/terms" className={styles.link}>
            terms of service
          </Link>
          . Where the two conflict, the terms govern.
        </p>
      </>
    ),
  },
];

export default function RefundPolicyPage() {
  return (
    <>
      <SiteHeader active="/refund-policy" />

      <main id="main">
        <div className="container">
          <div className={`${styles.page} ${styles.layout}`}>
            <header className={styles.head}>
              <span className="eyebrow">Legal</span>
              <h1 className={styles.title}>Refund policy</h1>
              <p className={styles.lede}>
                Prepaid credits, no subscription. Unspent credit comes back within 30 days; spent
                credit does not, because the tokens were already served.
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
                  Questions about a charge go to{" "}
                  <a href="mailto:billing@cortexgate.ai" className={styles.link}>
                    billing@cortexgate.ai
                  </a>
                  .
                </p>
                <div className={styles.footLinks}>
                  <Link href="/terms" className={styles.link}>
                    Terms of service
                  </Link>
                  <Link href="/privacy" className={styles.link}>
                    Privacy policy
                  </Link>
                  <Link href="/wallet" className={styles.link}>
                    Credits wallet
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
