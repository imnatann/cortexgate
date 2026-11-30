"use client";

import Link from "next/link";
import { useEffect } from "react";
import styles from "./error.module.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <main id="main" className={styles.wrap}>
      <section className={styles.card} aria-labelledby="error-title">
        <span className="eyebrow">System recovery</span>
        <h1 id="error-title" className={styles.title}>
          Something unexpected interrupted this view
        </h1>
        <p className={styles.copy}>
          The edge route returned an unhandled error while rendering this page. Your API keys,
          routing rules, and wallet ledger remain intact.
        </p>
        {error.digest ? (
          <p className={styles.digest}>
            Reference: <code className="mono">{error.digest}</code>
          </p>
        ) : null}
        <div className={styles.actions}>
          <button type="button" className="btn btn-solid" onClick={reset}>
            Try again
          </button>
          <Link href="/" className="btn btn-outline">
            Return to home
          </Link>
        </div>
      </section>
    </main>
  );
}
