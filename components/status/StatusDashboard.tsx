"use client";

import { useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import InlineNotice from "@/components/ui/InlineNotice";
import { useEnvironment } from "@/components/ui/EnvironmentContext";
import type { Pop, Provider, StatusRegion } from "@/lib/data";
import type { ProviderSettings } from "@/lib/providers/settings";
import { WHITEPAPER_SECTIONS } from "@/lib/statusMetadata";
import AdaptersSection from "./AdaptersSection";
import AttestationComplianceSection from "./AttestationComplianceSection";
import EdgeWorldMap from "./EdgeWorldMap";
import StatusHero from "./StatusHero";
import UpstreamPoolSection from "./UpstreamPoolSection";
import UptimeGrid from "./UptimeGrid";
import ZeroRetentionFlow from "./ZeroRetentionFlow";
import styles from "@/app/status/status.module.css";

interface StatusDashboardProps {
  operationalPops: number;
  uptime90dPct: number;
  globalP99Ms: number;
  totalPoolNodes: number;
  attestationHash: string;
  pops: Pop[];
  statusRegions: StatusRegion[];
  providers: Provider[];
  settings: ProviderSettings[];
}

export default function StatusDashboard({
  operationalPops,
  uptime90dPct,
  globalP99Ms,
  totalPoolNodes,
  attestationHash,
  pops,
  statusRegions,
  providers,
  settings,
}: StatusDashboardProps) {
  const envSummary = useEnvironment();
  const [selectedPop, setSelectedPop] = useState("SGP-01");
  const [whitepaperOpen, setWhitepaperOpen] = useState(false);
  const mapSectionRef = useRef<HTMLElement>(null);

  const configuredUpstreams = settings.filter((entry) => entry.configured).length;

  function handleJumpToPop(code: string) {
    setSelectedPop(code);
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className={styles.mainPage}>
      {envSummary.isStaging ? (
        <InlineNotice tone="warn" title="Staging environment guardrails active">
          Mode: STAGING | Upstream policy: {envSummary.upstreamMode.toUpperCase()} | Key prefix:{" "}
          {envSummary.keyPrefix}* | DB: {envSummary.maskedDbTarget ?? "fixtures fallback"} |
          Search indexing disabled (noindex).
        </InlineNotice>
      ) : null}

      <StatusHero
        operationalPops={operationalPops}
        uptime90dPct={uptime90dPct}
        globalP99Ms={globalP99Ms}
        totalPoolNodes={totalPoolNodes}
        onOpenWhitepaper={() => setWhitepaperOpen(true)}
      />

      {/* Section 01: Interactive Global Edge Topology */}
      <section ref={mapSectionRef} className={styles.section} aria-labelledby="edge-title">
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>01 · Edge Topology</span>
            <h2 id="edge-title" className={styles.sectionTitle}>
              {operationalPops} flagship regions, one anycast address
            </h2>
          </div>
          <p className={styles.sectionNote}>
            Hover any PoP node to inspect local latency and pool depth. Click a node to lock
            great-circle geodesic peer routes.
          </p>
        </div>

        <EdgeWorldMap
          pops={pops}
          regions={statusRegions}
          selectedPop={selectedPop}
          onSelectPop={setSelectedPop}
        />
      </section>

      {/* Section 02: Per-PoP 90-Day Historical Availability */}
      <section className={styles.section} aria-labelledby="uptime-title">
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>02 · Historical Availability</span>
            <h2 id="uptime-title" className={styles.sectionTitle}>
              90-day uptime &amp; regional SLA bars
            </h2>
          </div>
          <p className={styles.sectionNote}>
            Rolling daily telemetry per anycast PoP. Select any PoP code badge to spotlight it on
            the topology map above.
          </p>
        </div>

        <UptimeGrid
          pops={pops}
          regions={statusRegions}
          selectedPop={selectedPop}
          onJumpToPop={handleJumpToPop}
        />
      </section>

      {/* Section 03: Upstream Pool Health */}
      <section className={styles.section} aria-labelledby="pool-title">
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>03 · Upstream Pool Health</span>
            <h2 id="pool-title" className={styles.sectionTitle}>
              Provider fleet across {totalPoolNodes.toLocaleString("en-US")} servers
            </h2>
          </div>
          <p className={styles.sectionNote}>
            Median TTFT is measured from ingress handshake until the chosen publisher node yields the
            first streaming token.
          </p>
        </div>

        <UpstreamPoolSection providers={providers} />
      </section>

      {/* Section 04: Gateway Adapters */}
      <section className={styles.section} aria-labelledby="upstreams-title">
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>04 · Gateway Upstream Adapters</span>
            <h2 id="upstreams-title" className={styles.sectionTitle}>
              {configuredUpstreams} of {settings.length} runtime adapters configured
            </h2>
          </div>
          <p className={styles.sectionNote}>
            Adapter configuration reads dynamically from Postgres and environment variables. Copy an
            adapter block below to override upstream routing.
          </p>
        </div>

        <AdaptersSection settings={settings} />
      </section>

      {/* Section 05: Security, Volatile RAM & SHA-256 Attestation */}
      <section id="guardrails" className={styles.section} aria-labelledby="retention-title">
        <div className={styles.sectionHeader}>
          <div>
            <span className={styles.sectionEyebrow}>05 · Zero Retention &amp; Security</span>
            <h2 id="retention-title" className={styles.sectionTitle}>
              Prompt bodies live in volatile RAM only
            </h2>
          </div>
          <p className={styles.sectionNote}>
            Terminated over TLS 1.3, streamed across direct HTTP/2 pass-through, and explicitly
            scrubbed with 0x00 on stream completion.
          </p>
        </div>

        <ZeroRetentionFlow />

        <AttestationComplianceSection
          attestationHash={attestationHash}
          onOpenWhitepaper={() => setWhitepaperOpen(true)}
        />
      </section>

      {/* Architecture Whitepaper & Enclave Attestation Modal */}
      <Modal
        open={whitepaperOpen}
        onClose={() => setWhitepaperOpen(false)}
        title="Zero-Retention Architecture Specification"
        width={620}
        footer={
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", gap: 12 }}>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
              Spec v2.4 · Hash {attestationHash.slice(0, 14)}…
            </span>
            <button
              type="button"
              className="btn btn-solid"
              onClick={() => setWhitepaperOpen(false)}
            >
              Close Preview
            </button>
          </div>
        }
      >
        <p className={styles.wpLead}>
          CortexGate treats inference confidentiality as a memory-lifetime guarantee rather than a
          policy promise. Prompt and completion bytes are never persisted to SSD, NVMe, swap files,
          or shared asynchronous queues.
        </p>

        <div className={styles.wpStack}>
          {WHITEPAPER_SECTIONS.map((item) => (
            <div key={item.id} className={styles.wpCard}>
              <h4 className={styles.wpCardTitle}>{item.title}</h4>
              <p className={styles.wpCardBody}>{item.body}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
