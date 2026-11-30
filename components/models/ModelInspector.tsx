"use client";

import Link from "next/link";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import CodeBlock from "@/components/ui/CodeBlock";
import CopyButton from "@/components/ui/CopyButton";
import type { Model } from "@/lib/data";
import { classNames, ms, pct, usd } from "@/lib/format";
import styles from "../../app/models/models.module.css";

interface ModelInspectorProps {
  model: Model;
}

const TIER_SHARES = [0.44, 0.27, 0.18, 0.11];
const TIER_MULTIPLIERS = [0.92, 1, 1.08, 1.18];

function formatInt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function buildTiers(model: Model): Array<{ price: number; count: number }> {
  const counts = TIER_SHARES.map((share) => Math.max(1, Math.round(model.nodes * share)));
  const assigned = counts[0] + counts[1] + counts[2];
  counts[3] = Math.max(1, model.nodes - assigned);
  return TIER_MULTIPLIERS.map((multiplier, index) => ({
    price: model.poolIn * multiplier,
    count: counts[index],
  }));
}

export default function ModelInspector({ model }: ModelInspectorProps) {
  const tiers = buildTiers(model);
  const tierMax = Math.max(...tiers.map((tier) => tier.count));
  const snippet = `const res = await fetch("https://api.cortexgate.ai/v1/chat/completions", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: \`Bearer \${process.env.CORTEXGATE_API_KEY}\`,
  },
  body: JSON.stringify({
    model: "${model.id}",
    messages: [{ role: "user", content: "Summarize the incident log." }],
  }),
});`;

  return (
    <div className={styles.inspector}>
      <div className={styles.inspectorBody}>
        <header className={styles.inspectorHeader}>
          <p className={styles.inspectorLabel}>Selected model · {model.provider}</p>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <ProviderIcon provider={model.provider} size={18} />
            <h2 className={styles.inspectorName}>{model.name}</h2>
          </div>
          <div className={styles.inspectorIdRow}>
            <code className={styles.inspectorId}>{model.id}</code>
            <CopyButton value={model.id} label="Copy ID" variant="ghost" />
          </div>
        </header>

        <div className={styles.rateGroup}>
          <div className={styles.rateBlock}>
            <div className={styles.ratePrimary}>
              <p className={styles.rateLabel}>Pool rate / 1M in</p>
              <p className={styles.rateValue}>{usd(model.poolIn)}</p>
            </div>
            <div className={styles.rateCompare}>
              <p className={styles.rateLabel}>List rate</p>
              <p className={styles.rateList}>{usd(model.listIn)}</p>
              <span className={styles.discountTag}>-{Math.round(model.discount)}%</span>
            </div>
          </div>
          <p className={styles.rateNote}>
            Output {usd(model.poolOut)} per 1M against {usd(model.listOut)} official. Cleared{" "}
            {pct(model.discount, 0)} below list.
          </p>
        </div>

        <dl className={styles.specGrid}>
          <div className={styles.specCell}>
            <dt className={styles.specLabel}>Context window</dt>
            <dd className={styles.specValue}>{formatInt(model.context)}</dd>
          </div>
          <div className={styles.specCell}>
            <dt className={styles.specLabel}>Max output</dt>
            <dd className={styles.specValue}>{formatInt(model.maxOutput)}</dd>
          </div>
          <div className={styles.specCell}>
            <dt className={styles.specLabel}>P95 TTFT</dt>
            <dd className={styles.specValue}>{ms(model.ttftMs)}</dd>
          </div>
          <div className={styles.specCell}>
            <dt className={styles.specLabel}>Prompt cache</dt>
            <dd className={styles.specValue}>{model.cache}</dd>
          </div>
        </dl>

        <section className={styles.inspectorSection} aria-labelledby="liquidity-heading">
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle} id="liquidity-heading">
              Liquidity by price tier
            </h3>
            <span className={styles.sectionMeta}>{formatInt(model.nodes)} nodes</span>
          </div>
          <ul className={styles.tiers}>
            {tiers.map((tier) => (
              <li className={styles.tier} key={tier.price}>
                <div className={styles.tierHead}>
                  <span className={styles.tierPrice}>{usd(tier.price, 3)}</span>
                  <span className={styles.tierCount}>{formatInt(tier.count)} nodes</span>
                </div>
                <div className={styles.tierTrack} aria-hidden="true">
                  <span
                    className={styles.tierFill}
                    style={{ width: `${Math.round((tier.count / tierMax) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className={styles.tierNote}>Price per 1M input tokens at each depth level.</p>
        </section>

        <section className={styles.inspectorSection} aria-labelledby="surfaces-heading">
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle} id="surfaces-heading">
              API surfaces
            </h3>
            <span className={styles.sectionMeta}>{model.surfaces.length} live</span>
          </div>
          <ul className={styles.surfaces}>
            {model.surfaces.map((surface) => (
              <li className={styles.surfaceTag} key={surface}>
                {surface}
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.inspectorSection} aria-labelledby="snippet-heading">
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle} id="snippet-heading">
              Quick start
            </h3>
            <CopyButton value={snippet} label="Copy snippet" variant="ghost" />
          </div>
          <CodeBlock code={snippet} language="ts" filename="request.ts" />
        </section>
      </div>

      <div className={styles.inspectorFooter}>
        <Link
          className={classNames("btn", "btn-solid", styles.footerAction)}
          href={`/playground#model=${encodeURIComponent(model.id)}`}
        >
          Open in playground
        </Link>
        <Link className={classNames("btn", "btn-outline", styles.footerAction)} href="/combos">
          Add to combo
        </Link>
      </div>
    </div>
  );
}
