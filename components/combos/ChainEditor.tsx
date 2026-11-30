"use client";

import { Fragment } from "react";
import InlineNotice from "@/components/ui/InlineNotice";
import CopyButton from "@/components/ui/CopyButton";
import SelectMenu, { type SelectOption } from "@/components/ui/SelectMenu";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import { LockIcon } from "@/components/ui/icons";
import type { CachePolicy, Model } from "@/lib/data";
import { classNames, pct, usd } from "@/lib/format";
import styles from "@/app/combos/combos.module.css";

export interface ChainStep {
  uid: string;
  modelId: string;
  cache: CachePolicy;
  trigger: string;
}

export type NoticeTone = "info" | "success" | "warn";

export interface EditorNotice {
  tone: NoticeTone;
  title: string;
  body: string;
}

/** Traffic weight by position: primary carries most, each fallback half the previous one. */
export function stepWeight(index: number, total: number): number {
  if (total <= 0) return 0;
  const raw = Math.pow(2, total - 1 - index);
  const sum = Math.pow(2, total) - 1;
  return raw / sum;
}

export function blendRates(
  steps: ChainStep[],
  modelById: Record<string, Model>,
): { pool: number; list: number; discount: number } {
  let pool = 0;
  let list = 0;
  steps.forEach((step, index) => {
    const model = modelById[step.modelId];
    if (!model) return;
    const weight = stepWeight(index, steps.length);
    pool += weight * model.poolIn;
    list += weight * model.listIn;
  });
  const discount = list > 0 ? (1 - pool / list) * 100 : 0;
  return { pool, list, discount };
}

export function roleLabel(index: number): string {
  return index === 0 ? "PRIMARY" : `FALLBACK ${index}`;
}

interface ChainEditorProps {
  models: Model[];
  modelById: Record<string, Model>;
  slug: string;
  steps: ChainStep[];
  dirty: boolean;
  invalid: boolean;
  isSystem?: boolean;
  readOnly?: boolean;
  notice: EditorNotice | null;
  testResult: EditorNotice | null;
  onModelChange: (uid: string, modelId: string) => void;
  onMove: (uid: string, direction: -1 | 1) => void;
  onRemove: (uid: string) => void;
  onAdd: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onTestFailover: () => void;
}

function ChevronIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction === "up" ? <path d="M3.5 9.5 8 5l4.5 4.5" /> : <path d="M3.5 6.5 8 11l4.5-4.5" />}
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8" />
      <path d="M6.8 7v4M9.2 7v4" />
    </svg>
  );
}

export default function ChainEditor({
  models,
  modelById,
  slug,
  steps,
  dirty,
  invalid,
  isSystem = false,
  readOnly = false,
  notice,
  testResult,
  onModelChange,
  onMove,
  onRemove,
  onAdd,
  onSave,
  onDiscard,
  onTestFailover,
}: ChainEditorProps) {
  const { pool, list, discount } = blendRates(steps, modelById);
  const canAdd = !readOnly && steps.length < models.length;
  const modelOptions: SelectOption[] = models.map((option) => ({
    value: option.id,
    label: option.name,
    hint: option.id,
    badge: `${usd(option.poolIn, 2)}/1M`,
    provider: option.provider,
  }));

  return (
    <section className={styles.editor} aria-label="Combo editor">
      <div className={styles.editorBar}>
        <div className={styles.aliasGroup}>
          <span className={styles.alias}>{slug}</span>
          {isSystem ? (
            <span className={styles.systemBadge} data-locked={readOnly ? "true" : "false"}>
              <LockIcon size={10} />
              {readOnly ? "System · Read-only" : "System"}
            </span>
          ) : null}
          <CopyButton value={slug} label="Copy alias" variant="ghost" />
        </div>
        <div className={styles.barActions}>
          <button
            type="button"
            className={classNames("btn", "btn-outline", styles.compactBtn)}
            onClick={onTestFailover}
          >
            Test failover
          </button>
          <button
            type="button"
            className={classNames("btn", "btn-ghost", styles.compactBtn)}
            onClick={onDiscard}
            disabled={readOnly || !dirty}
          >
            Discard
          </button>
          <button
            type="button"
            className={classNames("btn", "btn-solid", styles.compactBtn)}
            onClick={onSave}
            disabled={readOnly || !dirty || invalid}
          >
            Save changes
          </button>
        </div>
      </div>

      <div className={styles.notices} aria-live="polite">
        {readOnly ? (
          <InlineNotice tone="info" title="System combo is read-only">
            Built-in system aliases are shared across workspaces and editable by platform admins
            only. Use + New combo above to clone this chain under your own alias.
          </InlineNotice>
        ) : null}
        {notice ? (
          <InlineNotice tone={notice.tone} title={notice.title}>
            {notice.body}
          </InlineNotice>
        ) : null}
        {testResult ? (
          <InlineNotice tone={testResult.tone} title={testResult.title}>
            {testResult.body}
          </InlineNotice>
        ) : null}
        {invalid ? (
          <InlineNotice tone="warn" title="Policy values need a fix">
            Save is blocked until the max price ceiling and the hedged request threshold hold valid
            numbers.
          </InlineNotice>
        ) : null}
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>Ordered fallback chain</h2>
          <p className={styles.sectionNote}>Requests enter at step 01 and move down only on failure.</p>
        </div>

        <div className={styles.summary} aria-live="polite">
          <div className={styles.summaryCell}>
            <span className={styles.summaryLabel}>Blended pool rate</span>
            <span className={`${styles.summaryValue} ${styles.summaryBlue}`}>
              {usd(pool, 3)}
              <span className={styles.summaryUnit}>/1M</span>
            </span>
            <span className={styles.summaryNote}>List {usd(list, 3)}/1M</span>
          </div>
          <div className={styles.summaryCell}>
            <span className={styles.summaryLabel}>Blended discount</span>
            <span className={`${styles.summaryValue} ${styles.summaryOk}`}>-{pct(discount, 1)}</span>
            <span className={styles.summaryNote}>Traffic weighted</span>
          </div>
          <div className={styles.summaryCell}>
            <span className={styles.summaryLabel}>Step count</span>
            <span className={styles.summaryValue}>
              {steps.length}
              <span className={styles.summaryUnit}>{steps.length === 1 ? "step" : "steps"}</span>
            </span>
            <span className={styles.summaryNote}>Reordering re-blends</span>
          </div>
        </div>

        <ol className={styles.chain}>
          {steps.map((step, index) => {
            const model = modelById[step.modelId];
            const name = model?.name ?? step.modelId;
            return (
              <Fragment key={step.uid}>
                {index > 0 ? (
                  <li className={styles.connector}>
                    <span className={styles.connectorTag}>{step.trigger}</span>
                  </li>
                ) : null}
                <li className={styles.step} data-primary={index === 0 ? "true" : "false"}>
                  {index > 0 ? <span className={styles.trackIn} aria-hidden="true" /> : null}
                  {index < steps.length - 1 ? (
                    <span className={styles.trackOut} aria-hidden="true" />
                  ) : null}
                  <div className={styles.stepHead}>
                    <span className={styles.stepOverline}>
                      <span className={styles.stepIndex}>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={styles.roleTag}>{roleLabel(index)}</span>
                      {model?.provider ? (
                        <ProviderIcon provider={model.provider} size={14} />
                      ) : null}
                    </span>
                    <div className={styles.stepActions}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => onMove(step.uid, -1)}
                        disabled={readOnly || index === 0}
                        aria-label={`Move ${name} up one step`}
                        title="Move up"
                      >
                        <ChevronIcon direction="up" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => onMove(step.uid, 1)}
                        disabled={readOnly || index === steps.length - 1}
                        aria-label={`Move ${name} down one step`}
                        title="Move down"
                      >
                        <ChevronIcon direction="down" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        data-danger="true"
                        onClick={() => onRemove(step.uid)}
                        disabled={readOnly || steps.length === 1}
                        aria-label={`Remove ${name} from the chain`}
                        title="Remove step"
                      >
                        <RemoveIcon />
                      </button>
                    </div>
                  </div>

                  <div className={styles.stepBody}>
                    <div className={styles.stepField}>
                      <span className={styles.fieldLabel} id={`model-label-${step.uid}`}>
                        Model, step {index + 1}
                      </span>
                      <SelectMenu
                        id={`model-${step.uid}`}
                        ariaLabelledBy={`model-label-${step.uid}`}
                        options={modelOptions}
                        value={step.modelId}
                        disabled={readOnly}
                        onChange={(nextId) => onModelChange(step.uid, nextId)}
                        minMenuWidth={340}
                      />
                    </div>

                    <div className={styles.stepMeta}>
                      <span className={styles.rate}>
                        Pool <strong>{usd(model?.poolIn ?? 0, 2)}</strong> / 1M in
                      </span>
                      <span className={styles.cacheTag}>{step.cache}</span>
                    </div>
                  </div>
                </li>
              </Fragment>
            );
          })}
        </ol>
        <div className={styles.addRow}>
          <button
            type="button"
            className={styles.addBtn}
            onClick={onAdd}
            disabled={!canAdd}
            title={
              readOnly
                ? "System combos are read-only for standard users."
                : canAdd
                  ? undefined
                  : "Every available model is already in this chain."
            }
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M8 3v10M3 8h10" />
            </svg>
            Add fallback model
          </button>
        </div>
      </div>

      <div className={styles.editorFooter}>
        <p className={styles.dirtyNote}>
          {dirty ? "Draft differs from the saved combo" : "Draft matches the saved combo"}
        </p>
        <p className={styles.dirtyNote}>Draft combo. Changes apply to this workspace only.</p>
      </div>
    </section>
  );
}
