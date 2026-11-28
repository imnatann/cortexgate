import * as seo from "@/lib/seo";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { CheckIcon } from "@/components/ui/icons";
import { ms, pct, usd } from "@/lib/format";
import { starterGrantUsd, statusHeadline } from "@/lib/data";
import { getConsoleData } from "@/lib/db/queries";
import AuthForm from "@/components/auth/AuthForm";
import styles from "./auth.module.css";

export const metadata = seo.pageMetadata({
  title: "Claim $2 free credit and start routing",
  description:
    "Open a CortexGate workspace with the starter sandbox: pooled inference behind one endpoint, per-token billing, and no monthly plan.",
  path: "/auth",
});

const checklist = [
  `${usd(starterGrantUsd)} starter credit, no card required`,
  "No monthly plan, credits do not expire",
  "Drop-in OpenAI, Anthropic and Responses endpoints",
];

export const dynamic = "force-dynamic";

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const signInConfigured = Boolean(
    process.env.CORTEXGATE_SESSION_SECRET || process.env.CORTEXGATE_SECRET,
  );
  const { providers } = await getConsoleData();
  const poolNodeLabel = providers
    .reduce((sum, provider) => sum + provider.poolNodes, 0)
    .toLocaleString("en-US");

  return (
    <div className={styles.page}>
      <section className={styles.aside} aria-labelledby="auth-aside-title">
        <header className={styles.asideTop}>
          <Link href="/" className={styles.brand} aria-label="CortexGate home">
            <Logo size={26} wordmark />
          </Link>
          <nav className={styles.asideNav} aria-label="Page utilities">
            <Link href="/playground" className={styles.navLink}>
              Playground
            </Link>
            <Link href="/docs" className={styles.navLink}>
              Docs
            </Link>
            <Link href="/status" className={styles.navLink}>
              Security
            </Link>
            <ThemeSwitcher />
          </nav>
        </header>

        <div className={styles.asideBody}>
          <div className={styles.emblem}>
            <svg
              viewBox="0 0 360 360"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <circle
                className={styles.emblemRing}
                cx="180"
                cy="180"
                r="150"
                strokeDasharray="2 9"
                opacity="0.55"
              />
              <circle cx="180" cy="180" r="118" opacity="0.22" />
              <path d="M52 300V158L180 54l128 104v142" strokeWidth="1.2" opacity="0.9" />
              <path d="M92 278V172l88-70 88 70v106" opacity="0.4" />
              <path d="M124 190l56-46 56 46" strokeWidth="1.2" opacity="0.85" />
              <path d="M112 224l68-24 68 24-68 24-68-24Z" opacity="0.8" />
              <path d="M112 250l68-24 68 24-68 24-68-24Z" opacity="0.55" />
              <path d="M112 276l68-24 68 24-68 24-68-24Z" opacity="0.3" />
              <line x1="180" y1="14" x2="180" y2="48" opacity="0.28" />
              <line x1="180" y1="312" x2="180" y2="346" opacity="0.28" />
              <line x1="14" y1="180" x2="48" y2="180" opacity="0.28" />
              <line x1="312" y1="180" x2="346" y2="180" opacity="0.28" />
            </svg>
          </div>

          <div className={styles.statusCard}>
            <span className={styles.badge}>Starter sandbox included</span>
            <h1 className={styles.headline} id="auth-aside-title">
              Start routing in 30 seconds.
            </h1>
            <ul className={styles.checklist}>
              {checklist.map((item) => (
                <li className={styles.checkRow} key={item}>
                  <span className={styles.checkIcon}>
                    <CheckIcon size={12} />
                  </span>
                  <span className={styles.checkText}>{item}</span>
                </li>
              ))}
            </ul>
          </div>

        </div>

        <div className={styles.ticker} role="group" aria-label="Pool status">
          <span className={styles.tickerItem}>
            <span className="status-dot" aria-hidden="true" />
            <span className={styles.tickerValue}>{poolNodeLabel}</span> pool nodes
          </span>
          <span className={styles.tickerItem}>
            <span className={styles.tickerValue}>{ms(statusHeadline.globalP99Ms)}</span> P99
            overhead
          </span>
          <span className={styles.tickerItem}>
            <span className={styles.tickerValue}>{pct(statusHeadline.uptime90dPct, 3)}</span> SLA,
            90 day
          </span>
        </div>
      </section>

      <main id="main" className={styles.main}>
        {signInConfigured ? null : (
          <p role="status" className={styles.secretNotice}>
            Set CORTEXGATE_SESSION_SECRET (or CORTEXGATE_SECRET) in .env to enable sign-in.
          </p>
        )}
        <AuthForm next={next ?? ""} />
      </main>
    </div>
  );
}
