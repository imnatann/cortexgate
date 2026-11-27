"use client";

import { useId, useState } from "react";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import CopyButton from "@/components/ui/CopyButton";
import CodeBlock from "@/components/ui/CodeBlock";
import { classNames } from "@/lib/format";
import styles from "@/app/combos/combos.module.css";

export type ReasoningEffort = "off" | "low" | "medium" | "high";

export interface PolicyState {
  stickyCache: boolean;
  reasoning: ReasoningEffort;
  priceCeiling: string;
  hedgeMs: string;
}

export const DEFAULT_POLICY: PolicyState = {
  stickyCache: true,
  reasoning: "medium",
  priceCeiling: "1.00",
  hedgeMs: "900",
};

export function priceError(value: string): string | null {
  const clean = value.trim();
  if (!clean) return "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.";
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    return "Use digits with up to two decimals, for example 1.00.";
  }
  const amount = Number(clean);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 5) {
    return "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.";
  }
  return null;
}

export function hedgeError(value: string): string | null {
  const clean = value.trim();
  if (!clean) return "Enter a threshold between 100 and 5000 ms.";
  if (!/^\d+$/.test(clean)) return "Use whole milliseconds, for example 900.";
  const amount = Number(clean);
  if (!Number.isFinite(amount) || amount < 100 || amount > 5000) {
    return "Enter a threshold between 100 and 5000 ms.";
  }
  return null;
}

const REASONING_OPTIONS: { value: ReasoningEffort; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const USAGE_TABS = [
  { id: "oi", label: "OpenAI SDK" },
  { id: "anthropic", label: "Anthropic SDK" },
  { id: "cli", label: "Claude Code CLI" },
];

type SnippetLanguage = "python" | "bash";

function usageSnippets(
  slug: string,
): { id: string; filename: string; language: SnippetLanguage; code: string }[] {
  return [
    {
      id: "oi",
      filename: "python · OpenAI SDK",
      language: "python",
      code: `from openai import OpenAI

client = OpenAI(
    base_url="https://api.cortexgate.ai/v1",
    api_key="sk-cg-your-key",
)

res = client.chat.completions.create(
    model="${slug}",
    messages=[{"role": "user", "content": "Refactor this module."}],
)

print(res.choices[0].message.content)`,
    },
    {
      id: "anthropic",
      filename: "python · Anthropic SDK",
      language: "python",
      code: `import anthropic

client = anthropic.Anthropic(
    base_url="https://api.cortexgate.ai",
    api_key="sk-cg-your-key",
)

msg = client.messages.create(
    model="${slug}",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Refactor this module."}],
)

print(msg.content[0].text)`,
    },
    {
      id: "cli",
      filename: "shell · Claude Code CLI",
      language: "bash",
      code: `export ANTHROPIC_BASE_URL="https://api.cortexgate.ai"
export ANTHROPIC_AUTH_TOKEN="sk-cg-your-key"

claude --model ${slug} -p "Refactor this module."`,
    },
  ];
}

interface PolicyGridProps {
  slug: string;
  policy: PolicyState;
  onChange: (patch: Partial<PolicyState>) => void;
}

export default function PolicyGrid({ slug, policy, onChange }: PolicyGridProps) {
  const [tab, setTab] = useState("oi");
  const priceId = useId();
  const hedgeId = useId();
  const priceHintId = `${priceId}-hint`;
  const hedgeHintId = `${hedgeId}-hint`;
  const reasoningName = useId();
  const reasoningLabelId = `${reasoningName}-label`;

  const priceIssue = priceError(policy.priceCeiling);
  const hedgeIssue = hedgeError(policy.hedgeMs);
  const snippets = usageSnippets(slug);

  return (
    <section className={styles.policy} aria-label="Routing and caching policy">
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Routing and caching policy</h2>
        <p className={styles.sectionNote}>Applied to every request that resolves this alias.</p>
      </div>

      <div className={styles.policyGrid}>
        <div className={styles.policyCell}>
          <p className={styles.cellLabel}>Sticky prompt caching</p>
          <Toggle
            checked={policy.stickyCache}
            onChange={(checked) => onChange({ stickyCache: checked })}
            label="Enabled"
            description="Pin consecutive turns to the same publisher node for 60 minutes to preserve Anthropic and OpenAI KV cache."
          />
        </div>

        <div className={styles.policyCell}>
          <div
            className={styles.segmentField}
            role="radiogroup"
            aria-labelledby={reasoningLabelId}
          >
            <span className={styles.cellLabel} id={reasoningLabelId}>
              Reasoning clamp
            </span>
            <div className={styles.segment}>
              {REASONING_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={styles.segmentOption}
                  data-checked={policy.reasoning === option.value ? "true" : "false"}
                >
                  <input
                    className={styles.segmentInput}
                    type="radio"
                    name={reasoningName}
                    value={option.value}
                    checked={policy.reasoning === option.value}
                    onChange={() => onChange({ reasoning: option.value })}
                  />
                  <span className={styles.segmentText}>{option.label}</span>
                </label>
              ))}
            </div>
            <p className={styles.policyHint}>
              Normalize reasoning effort across heterogeneous models before the request leaves the
              edge.
            </p>
          </div>
        </div>

        <div className={styles.policyCell}>
          <label className={styles.cellLabel} htmlFor={priceId}>
            Max price ceiling
          </label>
          <div className={styles.priceWrap}>
            <input
              id={priceId}
              className={classNames("input", styles.priceInput, priceIssue && styles.inputInvalid)}
              type="text"
              inputMode="decimal"
              value={policy.priceCeiling}
              onChange={(event) => onChange({ priceCeiling: event.currentTarget.value })}
              aria-invalid={priceIssue ? true : undefined}
              aria-describedby={`${priceHintId}${priceIssue ? ` ${priceId}-error` : ""}`}
            />
            <span className={styles.inputSuffix}>USD / 1M</span>
          </div>
          <p className={styles.policyHint} id={priceHintId}>
            Reject publisher nodes clearing above this threshold.
          </p>
          {priceIssue ? (
            <p className={styles.errorText} id={`${priceId}-error`} role="alert">
              {priceIssue}
            </p>
          ) : null}
        </div>

        <div className={styles.policyCell}>
          <label className={styles.cellLabel} htmlFor={hedgeId}>
            Hedged request threshold
          </label>
          <div className={styles.priceWrap}>
            <input
              id={hedgeId}
              className={classNames("input", styles.priceInput, hedgeIssue && styles.inputInvalid)}
              type="text"
              inputMode="numeric"
              value={policy.hedgeMs}
              onChange={(event) => onChange({ hedgeMs: event.currentTarget.value })}
              aria-invalid={hedgeIssue ? true : undefined}
              aria-describedby={`${hedgeHintId}${hedgeIssue ? ` ${hedgeId}-error` : ""}`}
            />
            <span className={styles.inputSuffix}>ms</span>
          </div>
          <p className={styles.policyHint} id={hedgeHintId}>
            Speculatively dispatch the fallback if the primary stalls past this point.
          </p>
          {hedgeIssue ? (
            <p className={styles.errorText} id={`${hedgeId}-error`} role="alert">
              {hedgeIssue}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.usage}>
        <div className={styles.usageHead}>
          <div>
            <h2 className={styles.sectionTitle}>Drop-in usage</h2>
            <p className={styles.usageNote}>
              Clients send the alias; the chain and policy resolve on the gateway.
            </p>
          </div>
          <Tabs
            items={USAGE_TABS}
            value={tab}
            onChange={setTab}
            ariaLabel="Usage preview language"
            size="sm"
          />
        </div>

        {snippets.map((snippet) => (
          <div
            key={snippet.id}
            className={styles.codePanel}
            id={`panel-${snippet.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${snippet.id}`}
            hidden={tab !== snippet.id}
          >
            <div className={styles.codeHead}>
              <span className={styles.codeName}>{snippet.filename}</span>
              <CopyButton value={snippet.code} label="Copy snippet" variant="ghost" />
            </div>
            <CodeBlock code={snippet.code} language={snippet.language} />
          </div>
        ))}

        <p className={styles.usageNote}>
          The alias and every fallback step bill per token. No subscription is attached to this
          route.
        </p>
      </div>
    </section>
  );
}
