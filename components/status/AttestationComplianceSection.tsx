"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CopyButton from "@/components/ui/CopyButton";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import styles from "@/app/status/status.module.css";

interface AttestationComplianceSectionProps {
  attestationHash: string;
  onOpenWhitepaper: () => void;
}

const COMPLIANCE_TARGETS = [
  {
    label: "SOC 2 Type II",
    scope: "Security, availability, and confidentiality controls over the hosted gateway.",
  },
  {
    label: "HIPAA",
    scope: "BAA path for buyers routing PHI through zero-retention keys.",
  },
  {
    label: "ISO 27001",
    scope: "Information security management across edge PoPs and pools.",
  },
  {
    label: "GDPR",
    scope: "Data processing terms for EU traffic, with EU-region PoP residency.",
  },
];

export default function AttestationComplianceSection({
  attestationHash,
  onOpenWhitepaper,
}: AttestationComplianceSectionProps) {
  const [countdown, setCountdown] = useState(58);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 60 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className={styles.retentionBottomGrid}>
      {/* Left: SHA-256 Runtime Attestation Silk Card */}
      <div className={styles.attestCard}>
        <SilkCanvas />
        <div className={styles.attestInner}>
          <div>
            <div className={styles.attestHead}>
              <div>
                <span className={styles.sectionEyebrow} style={{ marginBottom: 0 }}>
                  Runtime Image Integrity · ATT-01
                </span>
                <h3 className={styles.attestTitle}>SHA-256 Zero-Retention Attestation</h3>
              </div>
              <span className={styles.attestCountdown} aria-live="off">
                Recomputes in {countdown}s
              </span>
            </div>

            <div className={styles.attestHashBox} style={{ marginTop: 16 }}>
              <p className={styles.attestHashText}>SHA-256: {attestationHash}</p>
              <CopyButton
                value={attestationHash}
                label="Copy SHA-256"
                variant="ghost"
                className={styles.attestCopyBtn}
              />
            </div>

            <p className={styles.attestNote} style={{ marginTop: 14 }}>
              Recomputed every 60 seconds over the running Rust edge image binary, seccomp syscall
              allowlist, and <code>mlockall()</code> memory flags. Any checksum drift triggers
              automatic BGP withdrawal and opens a public incident.
            </p>
          </div>

          <div className={styles.attestActions}>
            <button type="button" className="btn btn-solid" onClick={onOpenWhitepaper}>
              Read Zero-Retention Whitepaper
            </button>
          </div>
        </div>
      </div>

      {/* Right: Compliance Posture */}
      <div className={styles.compliancePanel}>
        <div>
          <div className={styles.complianceHead}>
            <h3 className={styles.complianceTitle}>Compliance Posture</h3>
            <span className={styles.targetBadge}>Target, not achieved</span>
          </div>

          <ul className={styles.complianceGrid} style={{ marginTop: 16 }}>
            {COMPLIANCE_TARGETS.map((item) => (
              <li className={styles.complianceItem} key={item.label}>
                <div className={styles.complianceItemHead}>
                  <span className={styles.complianceLabel}>{item.label}</span>
                  <span className={styles.targetPill}>Target</span>
                </div>
                <p className={styles.complianceScope}>{item.scope}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className={styles.complianceFoot}>
          <span>Audit targets for hosted deployment; report links populate upon external attestation.</span>
          <Link href="/terms" className="btn btn-outline">
            View BAA terms →
          </Link>
        </div>
      </div>
    </div>
  );
}
