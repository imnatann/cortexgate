"use client";

import { useState } from "react";
import Toggle from "@/components/ui/Toggle";
import type { PolicyRow } from "@/lib/data";

const CARD_IDS = ["pol_zdr", "pol_pii", "pol_inject", "pol_cap"];

const BADGES = [
  "SOC 2 Type II target",
  "HIPAA target",
  "ISO 27001 target",
  "GDPR target",
];

export default function PolicyToggles({ policies }: { policies: PolicyRow[] }) {
  const rows = CARD_IDS.map((id) => policies.find((row) => row.id === id)).filter(
    (row): row is PolicyRow => Boolean(row),
  );
  const [state, setState] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      rows.map((row) => [row.id, row.status === "enforced"] as const),
    ),
  );

  const preview = {
    zero_data_retention: state.pol_zdr ?? false,
    pii_redaction: state.pol_pii ?? false,
    prompt_injection_screen: state.pol_inject ?? false,
    hard_spend_cap: state.pol_cap ?? false,
  };

  return (
    <article className="card lp-card lp-span-6" aria-labelledby="policy-card-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">06 / Institutional trust</span>
          <h3 className="lp-card-title" id="policy-card-title">
            Enterprise guardrails and zero retention
          </h3>
        </div>
      </div>

      <div className="lp-policy-grid">
        {rows.map((row) => (
          <div className="lp-policy-cell" key={row.id}>
            <Toggle
              checked={state[row.id] ?? false}
              onChange={(checked) =>
                setState((current) => ({ ...current, [row.id]: checked }))
              }
              label={row.name}
              description={row.action}
            />
            <span className="lp-policy-scope">{row.scope}</span>
          </div>
        ))}
      </div>

      <div className="lp-policy-preview">
        <span className="lp-policy-preview-label">Policy preview</span>
        <pre className="lp-policy-json">{JSON.stringify(preview, null, 2)}</pre>
      </div>

      <div className="lp-badges" aria-label="Compliance targets">
        {BADGES.map((badge) => (
          <span className="badge" key={badge}>
            {badge}
          </span>
        ))}
      </div>

      <p className="lp-card-foot">
        Toggles update the preview only. Enforced policies apply per key in the console.
      </p>
    </article>
  );
}
