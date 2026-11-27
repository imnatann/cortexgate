"use client";

import { useEffect, useId, useRef } from "react";
import CopyButton from "@/components/ui/CopyButton";
import StatusChip from "@/components/ui/StatusChip";
import { ChevronDownIcon, PauseIcon, RefreshIcon } from "@/components/ui/icons";
import { classNames, ms, usd } from "@/lib/format";
import styles from "@/app/playground/playground.module.css";

export type ArenaStatus = "idle" | "streaming" | "done" | "stopped";

export interface PaneOption {
  value: string;
  label: string;
}

export interface HeaderRow {
  name: string;
  value: string;
}

export interface TraceRow {
  label: string;
  value: string;
}

interface ArenaPaneProps {
  paneLabel: string;
  assistantLabel: string;
  options: PaneOption[];
  value: string;
  onSelect: (value: string) => void;
  poolBadge: string;
  routeLabel: string;
  metrics: { ttftMs: number; speed: number; cost: number };
  prompt: string;
  response: { text: string; status: ArenaStatus; language: string };
  headers: HeaderRow[];
  trace: TraceRow[];
  traceOpen: boolean;
  onToggleTrace: () => void;
  onStop: () => void;
  onRegenerate: () => void;
  canRun: boolean;
  emptyHint: string;
}

const STATUS_LABEL: Record<ArenaStatus, string> = {
  idle: "Ready",
  streaming: "Streaming",
  done: "Complete",
  stopped: "Stopped",
};

const STATUS_TONE: Record<ArenaStatus, "neutral" | "info" | "success" | "warn"> = {
  idle: "neutral",
  streaming: "info",
  done: "success",
  stopped: "warn",
};

// Placeholder for telemetry that has no measured value yet.
const NOT_MEASURED = "\u2014";

export default function ArenaPane({
  paneLabel,
  assistantLabel,
  options,
  value,
  onSelect,
  poolBadge,
  routeLabel,
  metrics,
  prompt,
  response,
  headers,
  trace,
  traceOpen,
  onToggleTrace,
  onStop,
  onRegenerate,
  canRun,
  emptyHint,
}: ArenaPaneProps) {
  const selectId = useId();
  const traceId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const streaming = response.status === "streaming";
  const idle = response.status === "idle";

  useEffect(() => {
    if (response.status !== "streaming") return;
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [response.status, response.text]);

  const caret = streaming ? <span className={styles.caret} aria-hidden="true" /> : null;

  return (
    <article className={styles.pane} aria-label={`${paneLabel}: ${assistantLabel}`}>
      <header className={styles.paneHeader}>
        <label className={styles.paneTag} htmlFor={selectId}>
          {paneLabel}
        </label>
        <select
          id={selectId}
          className={classNames("select", styles.paneSelect)}
          title={assistantLabel}
          value={value}
          onChange={(event) => onSelect(event.currentTarget.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <div className={styles.telemetry} data-idle={idle ? "true" : "false"}>
          <span
            className={styles.metricItem}
            aria-label={idle ? "Time to first token, not measured yet" : undefined}
          >
            <span className={styles.metricKey}>TTFT</span>
            <span>{idle ? NOT_MEASURED : ms(metrics.ttftMs)}</span>
          </span>
          <span
            className={styles.metricItem}
            aria-label={idle ? "Tokens per second, not measured yet" : undefined}
          >
            <span className={styles.metricKey}>Speed</span>
            <span>{idle ? NOT_MEASURED : `${Math.round(metrics.speed)} tok/s`}</span>
          </span>
          <span
            className={styles.metricItem}
            aria-label={idle ? "Run cost, not measured yet" : undefined}
          >
            <span className={styles.metricKey}>Cost</span>
            <span>{idle ? NOT_MEASURED : usd(metrics.cost, 5)}</span>
          </span>
        </div>

        <span className={styles.paneStatus}>
          <StatusChip
            tone={STATUS_TONE[response.status]}
            label={STATUS_LABEL[response.status]}
            dot={streaming}
          />
        </span>
      </header>

      <div className={styles.conversation} data-idle={idle ? "true" : "false"} ref={scrollRef}>
        {/* The draft lives in the composer; a bubble means this turn was sent. */}
        {prompt && (!idle || response.text) ? (
          <div className={styles.userBubble}>
            <span className={styles.bubbleRole}>You</span>
            <p>{prompt}</p>
          </div>
        ) : null}

        <div className={styles.assistantBlock}>
          <div className={styles.assistantMeta}>
            <span className={styles.assistantName}>{assistantLabel}</span>
            <span className={styles.assistantRoute}>
              {poolBadge} · {routeLabel}
            </span>
            <span className={styles.langTag}>
              {response.language === "md" ? "markdown" : response.language}
            </span>
          </div>

          {response.status === "idle" && !response.text ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>{assistantLabel}</p>
              <p>{emptyHint}</p>
            </div>
          ) : response.language === "md" ? (
            <div className={styles.mdBody}>
              {response.text}
              {caret}
            </div>
          ) : (
            <pre className={styles.codeBody}>
              <code>
                {response.text}
                {caret}
              </code>
            </pre>
          )}
        </div>
      </div>

      <p className={styles.sr} role="status">
        {`${assistantLabel} ${STATUS_LABEL[response.status].toLowerCase()}`}
      </p>

      <footer className={styles.paneFooter}>
        {streaming ? (
          <button type="button" className={classNames(styles.iconButton, styles.stopButton)} onClick={onStop}>
            <PauseIcon size={13} />
            Stop
          </button>
        ) : (
          <button
            type="button"
            className={styles.iconButton}
            onClick={onRegenerate}
            disabled={!canRun}
          >
            <RefreshIcon size={13} />
            Regenerate
          </button>
        )}

        {response.text ? <CopyButton value={response.text} label="Copy response" variant="ghost" /> : null}

        <span className={styles.footerSpacer} />

        <button
          type="button"
          className={styles.iconButton}
          aria-expanded={traceOpen}
          aria-controls={traceId}
          onClick={onToggleTrace}
        >
          Raw headers &amp; trace
          <ChevronDownIcon
            size={12}
            className={classNames(styles.chevron, traceOpen && styles.chevronOpen)}
          />
        </button>
      </footer>

      {traceOpen ? (
        <div className={styles.tracePanel} id={traceId}>
          <div className={styles.traceBlock}>
            <p className={styles.traceTitle}>Response headers</p>
            <dl className={styles.traceList}>
              {headers.map((row) => (
                <div className={styles.traceRow} key={row.name}>
                  <dt className={styles.traceName}>{row.name}</dt>
                  <dd className={styles.traceValue}>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={styles.traceBlock}>
            <p className={styles.traceTitle}>Trace</p>
            <dl className={styles.traceList}>
              {trace.map((row) => (
                <div className={styles.traceRow} key={row.label}>
                  <dt className={styles.traceName}>{row.label}</dt>
                  <dd className={styles.traceValue}>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      ) : null}
    </article>
  );
}
