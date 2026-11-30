import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className={`page-header-aura ${styles.auraMain}`}>
        <SilkCanvas />
        <section className={`cg-card ${styles.card}`} aria-labelledby="not-found-title">
          <div className={styles.codeRow}>
            <span className={styles.code}>404 · Unrouted Path</span>
            <span className={styles.route}>edge / unknown</span>
          </div>

          <Logo size={20} wordmark />

          <h1 id="not-found-title" className={styles.title}>
            That route is not in the clearinghouse.
          </h1>
          <p className={styles.body}>
            No market, console view, or documentation page matches this path. Jump back to the live
            gateway overview, inspect the model orderbook, or open API documentation.
          </p>

          <div className={styles.actions}>
            <Link href="/" className="btn btn-solid">
              Back to Home →
            </Link>
            <Link href="/models" className="btn btn-outline">
              Browse Orderbook
            </Link>
            <Link href="/docs" className="btn btn-outline">
              API Docs
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
