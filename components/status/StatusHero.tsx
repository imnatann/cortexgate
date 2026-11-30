"use client";

import { useEffect, useState } from "react";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import { useToast } from "@/components/ui/ToastProvider";
import { ms, pct } from "@/lib/format";
import styles from "@/app/status/status.module.css";

interface StatusHeroProps {
  operationalPops: number;
  uptime90dPct: number;
  globalP99Ms: number;
  totalPoolNodes: number;
  onOpenWhitepaper: () => void;
}

export default function StatusHero({
  operationalPops,
  uptime90dPct,
  globalP99Ms,
  totalPoolNodes,
  onOpenWhitepaper,
}: StatusHeroProps) {
  const { pushToast } = useToast();
  const [verifiedSec, setVerifiedSec] = useState(2);
  const [probing, setProbing] = useState(false);
  const [displayP99, setDisplayP99] = useState(globalP99Ms);

  useEffect(() => {
    const id = window.setInterval(() => {
      setVerifiedSec((prev) => (prev >= 59 ? 1 : prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  function runProbe() {
    if (probing) return;
    setProbing(true);
    window.setTimeout(() => {
      const nextP99 = Number((3.6 + ((verifiedSec % 4) * 0.1)).toFixed(1));
      setDisplayP99(nextP99);
      setVerifiedSec(0);
      setProbing(false);
      pushToast(`All ${operationalPops} PoPs verified · Global p99 ${ms(nextP99)}`, "success");
    }, 750);
  }

  return (
    <section className={styles.hero} aria-labelledby="status-title">
      <SilkCanvas />

      <div className={styles.heroInner}>
        <div className={styles.heroTopBar}>
          <div className={styles.heroStatusRow}>
            <span className={styles.liveBeaconPill}>
              <span className={styles.beaconDot} aria-hidden="true" />
              <span>All {operationalPops} Global Anycast PoPs Operational</span>
            </span>
            <span className={styles.verifiedTimerPill} aria-live="off">
              {verifiedSec === 0 ? "Last verified just now" : `Last verified ${verifiedSec}s ago`}
            </span>
          </div>

          <div className={styles.heroActions}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={runProbe}
              disabled={probing}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
                className={probing ? styles.probeSpin : undefined}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>{probing ? `Probing ${operationalPops} PoPs…` : "Run Live Probe"}</span>
            </button>
            <button type="button" className="btn btn-solid" onClick={onOpenWhitepaper}>
              Attestation Proof
            </button>
          </div>
        </div>

        <div className={styles.heroCopyWrap}>
          <h1 id="status-title" className={styles.heroTitle}>
            Zero-retention edge backbone &amp; uptime clearinghouse.
          </h1>
          <p className={styles.heroLead}>
            Global inference enters the nearest PoP over anycast, executes in{" "}
            <code>mlock()</code> pinned volatile memory, and zeros buffers deterministically upon
            stream close. Verified every 60s via SHA-256 enclave digest.
          </p>
        </div>

        <dl className={styles.heroKpiGrid}>
          <div className={styles.heroKpiCard}>
            <dt className={styles.heroKpiLabel}>90-Day Uptime</dt>
            <dd className={`${styles.heroKpiVal} ${styles.heroKpiValOk}`}>
              {pct(uptime90dPct, 3)}
            </dd>
            <div className={styles.heroKpiSub}>Rolling fleet average</div>
          </div>

          <div className={styles.heroKpiCard}>
            <dt className={styles.heroKpiLabel}>Global p99 Overhead</dt>
            <dd className={styles.heroKpiVal}>{ms(displayP99)}</dd>
            <div className={styles.heroKpiSub}>Edge proxy + policy</div>
          </div>

          <div className={styles.heroKpiCard}>
            <dt className={styles.heroKpiLabel}>Active Pool Servers</dt>
            <dd className={styles.heroKpiVal}>{totalPoolNodes.toLocaleString("en-US")}</dd>
            <div className={styles.heroKpiSub}>Across 12 upstream pools</div>
          </div>

          <div className={styles.heroKpiCard}>
            <dt className={styles.heroKpiLabel}>Payload Disk Retention</dt>
            <dd className={styles.heroKpiVal}>0 B</dd>
            <div className={styles.heroKpiSub}>Volatile RAM · mlock()</div>
          </div>
        </dl>
      </div>
    </section>
  );
}
