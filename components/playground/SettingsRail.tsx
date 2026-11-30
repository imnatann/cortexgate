"use client";

import { useId, useState, type ReactNode } from "react";
import Toggle from "@/components/ui/Toggle";
import SelectMenu from "@/components/ui/SelectMenu";
import { ChevronDownIcon } from "@/components/ui/icons";
import { classNames, pct, usd } from "@/lib/format";
import styles from "@/app/playground/playground.module.css";

export type GuardrailKey = "retention" | "pii" | "schema";

export interface GuardrailState {
  retention: boolean;
  pii: boolean;
  schema: boolean;
}

export interface SessionSummary {
  tokensIn: number;
  tokensOut: number;
  burn: number;
  saved: number;
  savedPct: number;
  projected: number;
  projectedIn: number;
  projectedOut: number;
}

interface SettingsRailProps {
  systemPrompt: string;
  onSystemPrompt: (value: string) => void;
  strategy: string;
  onStrategy: (value: string) => void;
  temperature: number;
  onTemperature: (value: number) => void;
  maxTokens: number;
  onMaxTokens: (value: number) => void;
  topP: number;
  onTopP: (value: number) => void;
  guardrails: GuardrailState;
  onGuardrail: (key: GuardrailKey, value: boolean) => void;
  session: SessionSummary;
}

type SectionKey = "prompt" | "routing" | "sampling" | "guardrails";

interface RailSectionProps {
  id: string;
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function formatInt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function costLabel(value: number): string {
  return usd(value, value >= 1 ? 2 : 5);
}

function RailSection({ id, title, meta, open, onToggle, children }: RailSectionProps) {
  return (
    <section className={styles.railSection}>
      <h2 className={styles.railHead}>
        <button
          type="button"
          className={styles.railToggle}
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
        >
          <span>{title}</span>
          <span className={styles.railToggleMeta}>
            {meta ? <span className={styles.railCount}>{meta}</span> : null}
            <ChevronDownIcon
              size={12}
              className={classNames(styles.railChevron, open && styles.railChevronOpen)}
            />
          </span>
        </button>
      </h2>
      <div className={styles.railBody} id={id} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

export default function SettingsRail({
  systemPrompt,
  onSystemPrompt,
  strategy,
  onStrategy,
  temperature,
  onTemperature,
  maxTokens,
  onMaxTokens,
  topP,
  onTopP,
  guardrails,
  onGuardrail,
  session,
}: SettingsRailProps) {
  const base = useId();
  const promptId = `${base}-prompt`;
  const strategyId = `${base}-strategy`;
  const temperatureId = `${base}-temperature`;
  const maxTokensId = `${base}-maxtokens`;
  const topPId = `${base}-topp`;
  const promptPanelId = `${base}-prompt-panel`;
  const routingPanelId = `${base}-routing-panel`;
  const samplingPanelId = `${base}-sampling-panel`;
  const guardrailsPanelId = `${base}-guardrails-panel`;

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    prompt: true,
    routing: true,
    sampling: true,
    guardrails: true,
  });

  return (
    <aside className={styles.rail} aria-label="Playground settings">
      <div className={styles.railScroll}>
        <RailSection
          id={promptPanelId}
          title="System prompt"
          meta={`${formatInt(systemPrompt.length)} chars`}
          open={openSections.prompt}
          onToggle={() => setOpenSections((prev) => ({ ...prev, prompt: !prev.prompt }))}
        >
          <label className="cg-visually-hidden" htmlFor={promptId}>
            System prompt
          </label>
          <textarea
            id={promptId}
            className={classNames("input", styles.railTextarea)}
            value={systemPrompt}
            onChange={(event) => onSystemPrompt(event.currentTarget.value)}
            spellCheck={false}
          />
          <p className={styles.railHint}>Sent before every turn in this session.</p>
        </RailSection>

        <RailSection
          id={routingPanelId}
          title="Routing strategy"
          open={openSections.routing}
          onToggle={() => setOpenSections((prev) => ({ ...prev, routing: !prev.routing }))}
        >
          <span className="cg-visually-hidden" id={`${strategyId}-label`}>
            Routing strategy
          </span>
          <SelectMenu
            id={strategyId}
            ariaLabelledBy={`${strategyId}-label`}
            value={strategy}
            onChange={onStrategy}
            minMenuWidth={240}
            options={[
              {
                value: "lowest-rate",
                label: "Lowest pool rate",
                hint: "Maximize savings below list",
              },
              {
                value: "lowest-ttft",
                label: "Lowest TTFT",
                hint: "Route to fastest edge PoP",
              },
              {
                value: "sticky-cache",
                label: "Sticky cache priority",
                hint: "Preserve warm KV prefix affinity",
              },
            ]}
          />
        </RailSection>

        <RailSection
          id={samplingPanelId}
          title="Sampling"
          open={openSections.sampling}
          onToggle={() => setOpenSections((prev) => ({ ...prev, sampling: !prev.sampling }))}
        >
          <div className={styles.rangeField}>
            <div className={styles.rangeHead}>
              <label className={styles.rangeLabel} htmlFor={temperatureId}>
                Temperature
              </label>
              <span className={styles.rangeValue}>{temperature.toFixed(2)}</span>
            </div>
            <input
              id={temperatureId}
              className="range"
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={temperature}
              onChange={(event) => onTemperature(Number(event.currentTarget.value))}
            />
            <div className={styles.rangeScale} aria-hidden="true">
              <span>0.00</span>
              <span>2.00</span>
            </div>
          </div>

          <div className={styles.rangeField}>
            <div className={styles.rangeHead}>
              <label className={styles.rangeLabel} htmlFor={maxTokensId}>
                Max tokens
              </label>
              <span className={styles.rangeValue}>{formatInt(maxTokens)}</span>
            </div>
            <input
              id={maxTokensId}
              className="range"
              type="range"
              min={256}
              max={8192}
              step={256}
              value={maxTokens}
              onChange={(event) => onMaxTokens(Number(event.currentTarget.value))}
            />
            <div className={styles.rangeScale} aria-hidden="true">
              <span>256</span>
              <span>8,192</span>
            </div>
          </div>

          <div className={styles.rangeField}>
            <div className={styles.rangeHead}>
              <label className={styles.rangeLabel} htmlFor={topPId}>
                Top p
              </label>
              <span className={styles.rangeValue}>{topP.toFixed(2)}</span>
            </div>
            <input
              id={topPId}
              className="range"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={topP}
              onChange={(event) => onTopP(Number(event.currentTarget.value))}
            />
            <div className={styles.rangeScale} aria-hidden="true">
              <span>0.00</span>
              <span>1.00</span>
            </div>
          </div>
        </RailSection>

        <RailSection
          id={guardrailsPanelId}
          title="Guardrails"
          open={openSections.guardrails}
          onToggle={() => setOpenSections((prev) => ({ ...prev, guardrails: !prev.guardrails }))}
        >
          <div className={styles.guardrails}>
            <Toggle
              checked={guardrails.retention}
              onChange={(next) => onGuardrail("retention", next)}
              label="Zero data retention"
              description="Prompt and completion bodies stay in volatile memory for the request only."
            />
            <Toggle
              checked={guardrails.pii}
              onChange={(next) => onGuardrail("pii", next)}
              label="PII redaction"
              description="Masks emails and phone numbers in the prompt preview."
            />
            <Toggle
              checked={guardrails.schema}
              onChange={(next) => onGuardrail("schema", next)}
              label="JSON schema mode"
              description="Constrains the response to a JSON object when the model supports it."
            />
          </div>
        </RailSection>
      </div>

      <section className={styles.session} aria-label="Session cost">
        <div className={styles.sessionHead}>
          <h2 className={styles.sessionTitle}>Session cost</h2>
          <span className={styles.sessionBurn}>{costLabel(session.burn)}</span>
        </div>
        <div className={styles.sessionRow}>
          <span className={styles.sessionKey}>Saved vs list</span>
          <span className={styles.sessionValue}>{costLabel(session.saved)}</span>
        </div>
        <div className={styles.sessionRow}>
          <span className={styles.sessionKey}>Saved rate</span>
          <span className={styles.sessionValue}>{pct(session.savedPct)}</span>
        </div>
        <div className={styles.sessionRow}>
          <span className={styles.sessionKey}>Tokens in / out</span>
          <span className={styles.sessionValue}>
            {formatInt(session.tokensIn)} / {formatInt(session.tokensOut)}
          </span>
        </div>
        <div className={classNames(styles.sessionRow, styles.sessionProject)}>
          <span className={styles.sessionKey}>Next call</span>
          <span className={styles.sessionValue}>{costLabel(session.projected)}</span>
        </div>
        <p className={styles.sessionNote}>
          {session.tokensIn === 0 && session.tokensOut === 0
            ? "No completed runs yet. The next call estimate uses the current settings."
            : `${formatInt(session.projectedIn)} input and ${formatInt(session.projectedOut)} output tokens at the current settings.`}
        </p>
      </section>
    </aside>
  );
}
