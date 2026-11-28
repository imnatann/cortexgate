import * as seo from "@/lib/seo";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import CopyButton from "@/components/ui/CopyButton";
import Sparkline from "@/components/ui/charts/Sparkline";
import UptimeGrid from "@/components/status/UptimeGrid";
import WhitepaperNotice from "@/components/status/WhitepaperNotice";
import { statusHeadline } from "@/lib/data";
import { getConsoleData } from "@/lib/db/queries";
import { loadProviderSettings } from "@/lib/providers/settings";
import { ms, pct } from "@/lib/format";
import styles from "./status.module.css";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Edge status and zero-retention attestation",
  description:
    "Live anycast PoP status, 90-day uptime per region, upstream fleet health, and the volatile-memory retention model behind the gateway.",
  path: "/status",
});

const POINTS = [
  { code: "SFO-01", x: 122, y: 104, labelX: 96, labelY: 92, anchor: "end" as const },
  { code: "IAD-02", x: 216, y: 102, labelX: 226, labelY: 92, anchor: "start" as const },
  { code: "LON-01", x: 380, y: 77, labelX: 366, labelY: 62, anchor: "end" as const },
  { code: "FRA-01", x: 398, y: 80, labelX: 410, labelY: 68, anchor: "start" as const },
  { code: "SGP-01", x: 599, y: 177, labelX: 590, labelY: 196, anchor: "middle" as const },
  { code: "TYO-01", x: 675, y: 109, labelX: 676, labelY: 96, anchor: "middle" as const },
];

const ARCS = [
  "M122 104 Q169 84 216 102",
  "M216 102 Q298 44 380 77",
  "M380 77 Q389 70 398 80",
  "M398 80 Q520 108 599 177",
  "M599 177 Q646 138 675 109",
  "M675 109 Q400 18 122 104",
];

const CONTINENTS = [
  "M58 84 L104 66 L150 58 L196 66 L214 88 L202 112 L180 118 L166 140 L150 162 L132 152 L116 124 L88 112 L66 100 Z",
  "M196 40 L226 34 L236 48 L222 62 L200 58 Z",
  "M168 188 L200 178 L216 200 L208 238 L190 274 L172 288 L160 252 L162 214 Z",
  "M346 70 L382 60 L404 70 L406 86 L386 98 L362 96 L348 86 Z",
  "M358 118 L406 110 L430 136 L424 178 L398 214 L372 202 L356 168 L350 140 Z",
  "M408 52 L500 42 L574 52 L628 66 L648 86 L634 108 L606 122 L568 118 L534 104 L488 108 L446 96 L416 78 Z",
  "M494 128 L520 122 L528 146 L514 172 L498 150 Z",
  "M556 148 L588 142 L602 162 L584 180 L566 170 Z",
  "M612 218 L660 212 L678 238 L662 264 L626 260 L606 238 Z",
  "M690 96 L700 92 L704 106 L694 112 Z",
  "M690 250 L708 246 L714 260 L696 266 Z",
];

const COMPLIANCE = [
  {
    label: "SOC 2 Type II",
    scope: "Security, availability, and confidentiality controls over the hosted gateway.",
  },
  {
    label: "HIPAA",
    scope: "BAA path for buyers who route protected health data through a zero-retention key.",
  },
  {
    label: "ISO 27001",
    scope: "Information security management for the edge fleet and publisher onboarding.",
  },
  {
    label: "GDPR",
    scope: "Data processing terms for EU traffic, with EU-region PoP residency.",
  },
];

const hostOf = (baseUrl: string) => {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return "not set";
  }
};

export default async function StatusPage() {
  const data = await getConsoleData();
  const providers = data.providers;
  const settings = await loadProviderSettings();
  const totalPoolNodes = providers.reduce((sum, provider) => sum + provider.poolNodes, 0);
  const configuredUpstreams = settings.filter((entry) => entry.configured).length;

  return (
    <>
      <SiteHeader active="/status" />

      <main id="main">
        <div className="container">
          <section className={styles.hero} aria-labelledby="status-title">
            <div className={styles.heroMain}>
              <p className={styles.heroStatus}>
                <span className="status-dot" aria-hidden="true" />
                <span className="mono">Operational</span>
              </p>
              <h1 id="status-title" className={styles.heroTitle}>
                All {statusHeadline.operationalPops} global anycast PoPs operational
              </h1>
              <p className={styles.heroSub}>
                Last verified {statusHeadline.lastVerified}. 90-day uptime{" "}
                {pct(statusHeadline.uptime90dPct, 3)} across the edge fleet.
              </p>
            </div>

            <dl className={styles.heroKpi}>
              <div className={styles.heroKpiItem}>
                <dt>Global p99 overhead</dt>
                <dd className="mono">{ms(statusHeadline.globalP99Ms)}</dd>
              </div>
              <div className={styles.heroKpiItem}>
                <dt>Active pool servers</dt>
                <dd className="mono">{totalPoolNodes.toLocaleString("en-US")}</dd>
              </div>
            </dl>
          </section>

          <section className={styles.section} aria-labelledby="edge-title">
            <div className="section-head">
              <div>
                <span className="eyebrow">Edge topology</span>
                <h2 id="edge-title" className={styles.sectionTitle}>
                  Six flagship regions, one anycast address
                </h2>
              </div>
              <p className={styles.sectionNote}>
                Traffic enters the nearest PoP. Arcs show the routing paths the edge measures
                against, not physical cable routes.
              </p>
            </div>

            <figure className={styles.mapFigure}>
              <svg
                className={styles.mapSvg}
                viewBox="0 0 760 320"
                role="img"
                aria-label="Dotted world map with six labelled CortexGate PoPs: San Francisco, Ashburn, London, Frankfurt, Singapore, and Tokyo, connected by routing arcs."
              >
                <defs>
                  <pattern
                    id="cg-map-dots"
                    width="7"
                    height="7"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="1.5" cy="1.5" r="1.05" className={styles.mapDot} />
                  </pattern>
                </defs>

                <g className={styles.mapLand}>
                  {CONTINENTS.map((path) => (
                    <path key={path} d={path} fill="url(#cg-map-dots)" />
                  ))}
                </g>

                <g className={styles.mapArcs}>
                  {ARCS.map((path) => (
                    <path key={path} d={path} />
                  ))}
                </g>

                <g>
                  {POINTS.map((point) => {
                    const isActive = point.code === "SGP-01";
                    return (
                      <g key={point.code}>
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r="7"
                          className={isActive ? styles.mapHaloActive : styles.mapHalo}
                        />
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r="2.6"
                          className={isActive ? styles.mapPinActive : styles.mapPin}
                        />
                        <text
                          x={point.labelX}
                          y={point.labelY}
                          textAnchor={point.anchor}
                          className={
                            isActive
                              ? `${styles.mapLabel} ${styles.mapLabelActive}`
                              : styles.mapLabel
                          }
                        >
                          {point.code}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
              <figcaption className={styles.mapCaption}>
                <span className="mono">SGP-01</span> is the PoP this page is served from.
              </figcaption>
            </figure>

            <UptimeGrid pops={data.pops} regions={data.statusRegions} />
          </section>

          <section className={styles.section} aria-labelledby="pool-title">
            <div className="section-head">
              <div>
                <span className="eyebrow">Upstream pool</span>
                <h2 id="pool-title" className={styles.sectionTitle}>
                  Provider health across {totalPoolNodes.toLocaleString("en-US")} machines
                </h2>
              </div>
              <p className={styles.sectionNote}>
                Median time to first token is measured at the edge, after the chosen capacity node answers.
              </p>
            </div>

            <div className={styles.providerGrid}>
              {providers.map((provider) => (
                <article className={styles.providerCard} key={provider.id}>
                  <div className={styles.providerHead}>
                    <h3 className={styles.providerName}>{provider.name}</h3>
                    <span
                      className={styles.providerStatus}
                      data-state={provider.status}
                    >
                      <span
                        className={provider.status === "operational" ? "dot" : "status-dot"}
                        aria-hidden="true"
                      />
                      {provider.status}
                    </span>
                  </div>

                  <div className={styles.providerSpark}>
                    <Sparkline
                      points={provider.spark}
                      ariaLabel={`${provider.name} median time to first token, last 12 samples`}
                      height={44}
                    />
                  </div>

                  <dl className={styles.providerMetrics}>
                    <div>
                      <dt>Pool servers</dt>
                      <dd className="mono">{provider.poolNodes}</dd>
                    </div>
                    <div>
                      <dt>Median TTFT</dt>
                      <dd className="mono">{ms(provider.medianTtftMs)}</dd>
                    </div>
                    <div>
                      <dt>Failover</dt>
                      <dd className="mono">{pct(provider.failoverRatePct, 2)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            <p className={styles.gridNote}>
              Failover is the share of requests rerouted to a second machine after a rate limit
              or timeout. A degraded fleet keeps serving while the edge shifts weight.
            </p>
          </section>

          <section className={styles.section} aria-labelledby="upstreams-title">
            <div className="section-head">
              <div>
                <span className="eyebrow">Gateway upstreams</span>
                <h2 id="upstreams-title" className={styles.sectionTitle}>
                  {configuredUpstreams} of {settings.length} adapters hold credentials
                </h2>
              </div>
              <p className={styles.sectionNote}>
                Adapter configuration is read from the environment on every request, so this list
                describes the running process. An upstream without credentials answers nothing —
                the gateway replies from its simulated body instead of forwarding.
              </p>
            </div>

            <div className={styles.providerGrid}>
              {settings.map((adapter) => {
                const configured = adapter.configured;
                return (
                  <article className={styles.providerCard} key={adapter.id}>
                    <div className={styles.providerHead}>
                      <h3 className={styles.providerName}>{adapter.label}</h3>
                      <span
                        className={styles.providerStatus}
                        data-state={configured ? "operational" : "degraded"}
                      >
                        <span
                          className={configured ? "dot" : "status-dot"}
                          aria-hidden="true"
                        />
                        {configured ? "configured" : "no key"}
                      </span>
                    </div>
                    <p className={styles.upstreamMeta}>
                      <span className="mono">{adapter.id}</span> · {adapter.protocol} ·{" "}
                      <span className="mono">{hostOf(adapter.baseUrl)}</span> ·{" "}
                      {adapter.accounts.length}{" "}
                      {adapter.accounts.length === 1 ? "account" : "accounts"}
                    </p>
                    <p className={styles.upstreamMeta}>
                      {configured ? (
                        "Reachable. Pin it with x-cortexgate-provider."
                      ) : (
                        <>
                          Set <span className="mono">{adapter.envPrefix}_BASE_URL</span> and{" "}
                          <span className="mono">{adapter.envPrefix}_API_KEY</span>.
                        </>
                      )}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>

          <section id="guardrails" className={styles.section} aria-labelledby="retention-title">
            <div className="section-head">
              <div>
                <span className="eyebrow">Zero retention</span>
                <h2 id="retention-title" className={styles.sectionTitle}>
                  Prompt bodies live in volatile memory only
                </h2>
              </div>
            </div>

            <div className={styles.retentionGrid}>
              <div className={styles.retentionLeft}>
                <p className={styles.retentionCopy}>
                  A request is decrypted at the edge, forwarded to one publisher server, and the
                  buffers are zeroed when the response closes. No prompt or completion body is
                  written to disk, and no queue holds it between stages.
                </p>

                <svg
                  className={styles.flowSvg}
                  viewBox="0 0 520 128"
                  role="img"
                  aria-label="Four stage flow: TLS 1.3 ingress, stateless Rust edge proxy, upstream network server, then instant memory zeroing."
                >
                  <g className={styles.flowBoxes}>
                    <rect x="1" y="26" width="112" height="60" rx="6" />
                    <rect x="136" y="26" width="112" height="60" rx="6" />
                    <rect x="271" y="26" width="112" height="60" rx="6" />
                    <rect x="406" y="26" width="112" height="60" rx="6" />
                  </g>
                  <g className={styles.flowArrows}>
                    <path d="M113 56 H136" />
                    <path d="M248 56 H271" />
                    <path d="M383 56 H406" />
                  </g>
                  <g className={styles.flowLabels}>
                    <text x="57" y="50" textAnchor="middle">TLS 1.3</text>
                    <text x="57" y="66" textAnchor="middle" className={styles.flowSub}>
                      ingress
                    </text>
                    <text x="192" y="50" textAnchor="middle">Edge proxy</text>
                    <text x="192" y="66" textAnchor="middle" className={styles.flowSub}>
                      stateless Rust
                    </text>
                    <text x="327" y="50" textAnchor="middle">Pool server</text>
                    <text x="327" y="66" textAnchor="middle" className={styles.flowSub}>
                      one request
                    </text>
                    <text x="462" y="50" textAnchor="middle">Zeroing</text>
                    <text x="462" y="66" textAnchor="middle" className={styles.flowSub}>
                      on close
                    </text>
                  </g>
                  <text x="260" y="112" textAnchor="middle" className={styles.flowFoot}>
                    no disk write, no replay buffer, no shared queue
                  </text>
                </svg>

                <div className={styles.attestation}>
                  <div className={styles.attestationHead}>
                    <span className="eyebrow">Attestation</span>
                    <CopyButton
                      value={statusHeadline.attestationHash}
                      label="Copy hash"
                      variant="ghost"
                    />
                  </div>
                  <p className={`mono ${styles.hash}`}>
                    SHA-256: {statusHeadline.attestationHash}
                  </p>
                  <p className={styles.hashNote}>
                    Recomputed every 60 seconds over the running edge image and its memory policy
                    flags. A mismatch opens an incident.
                  </p>
                </div>
              </div>

              <div className={styles.retentionRight}>
                <div className={styles.complianceHead}>
                  <h3 className={styles.complianceTitle}>Compliance targets</h3>
                  <span className={styles.targetBadge}>Target, not achieved</span>
                </div>

                <ul className={styles.complianceList}>
                  {COMPLIANCE.map((item) => (
                    <li className={styles.complianceCard} key={item.label}>
                      <div className={styles.complianceCardHead}>
                        <span className={styles.complianceLabel}>{item.label}</span>
                        <span className={styles.targetPill}>Target</span>
                      </div>
                      <p className={styles.complianceScope}>{item.scope}</p>
                    </li>
                  ))}
                </ul>

                <p className={styles.complianceNote}>
                  These are audit targets for the hosted gateway, not certifications held today.
                  Each card links to nothing until the report exists.
                </p>

                <div className={styles.complianceActions}>
                  <WhitepaperNotice />
                  <Link href="/terms" className="btn btn-outline">
                    View BAA terms
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
