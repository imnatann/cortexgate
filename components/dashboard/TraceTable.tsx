"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import StatusChip from "@/components/ui/StatusChip";
import { PauseIcon, PlayIcon } from "@/components/ui/icons";
import type { Model, Trace, TraceStatus } from "@/lib/data";
import { ms, usd } from "@/lib/format";
import TraceDrawer from "./TraceDrawer";
import styles from "@/app/dashboard/dashboard.module.css";

const MAX_ROWS = 14;
const TICK_MS = 3000;

type FilterId = "all" | TraceStatus;

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "200 OK", label: "200 OK" },
  { id: "CACHE HIT", label: "Cache hit" },
  { id: "FAILOVER", label: "Failover" },
  { id: "BLOCKED", label: "Blocked" },
];

const TONE: Record<TraceStatus, "success" | "info" | "warn" | "danger"> = {
  "200 OK": "success",
  "CACHE HIT": "info",
  FAILOVER: "warn",
  BLOCKED: "danger",
};

const SOURCES = [
  { route: "combo/coding-pro", modelId: "anthropic/claude-3.7-sonnet", pop: "SGP-01" },
  { route: "combo/coding-pro", modelId: "openai/gpt-5", pop: "SGP-01" },
  { route: "combo/reasoning-max", modelId: "meta/llama-4-405b", pop: "FRA-01" },
  { route: "combo/reasoning-max", modelId: "openai/o3-mini", pop: "FRA-01" },
  { route: "combo/budget-swarm", modelId: "openai/gpt-4.1-mini", pop: "IAD-02" },
  { route: "direct", modelId: "google/gemini-2.5-pro", pop: "LON-01" },
  { route: "combo/budget-swarm", modelId: "deepseek/deepseek-v4", pop: "SGP-01" },
  { route: "direct", modelId: "xai/grok-3", pop: "TYO-01" },
];

function clockTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Deterministic row: same step always yields the same tokens and cost. */
function buildTrace(step: number, date: Date, modelById: Record<string, Model>): Trace | null {
  const source = SOURCES[step % SOURCES.length];
  const model = modelById[source.modelId];
  if (!model) return null;
  const tokensIn = 480 + ((step * 613) % 6200);
  const tokensOut = 120 + ((step * 347) % 3200);
  const status: TraceStatus =
    step % 9 === 4 ? "CACHE HIT" : step % 13 === 6 ? "FAILOVER" : "200 OK";
  const cost =
    (tokensIn / 1_000_000) * model.poolIn + (tokensOut / 1_000_000) * model.poolOut;
  const suffix = (step * 9301 + 49297).toString(16).slice(-5).padStart(5, "0");

  return {
    id: `req_${suffix}`,
    time: clockTime(date),
    route: source.route,
    modelId: source.modelId,
    pop: source.pop,
    ttftMs: model.ttftMs + ((step * 17) % 24),
    tokensIn,
    tokensOut,
    cost: Number(cost.toFixed(6)),
    status,
  };
}

function costLabel(cost: number): string {
  return cost === 0 ? usd(0) : usd(cost, 6);
}

/** Thousands grouping without Intl so server and client markup match. */
function grouped(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export default function TraceTable({ traces, models }: { traces: Trace[]; models: Model[] }) {
  const modelById = useMemo(
    () => Object.fromEntries(models.map((model) => [model.id, model])),
    [models],
  );
  const [rows, setRows] = useState<Trace[]>(() => traces.slice(0, MAX_ROWS));
  const [live, setLive] = useState(true);
  const [filter, setFilter] = useState<FilterId>("all");
  const [selected, setSelected] = useState<Trace | null>(null);
  const stepRef = useRef(0);

  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      stepRef.current += 1;
      const next = buildTrace(stepRef.current, new Date(), modelById);
      if (!next) return;
      setRows((current) => [next, ...current].slice(0, MAX_ROWS));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [live, modelById]);

  const visible = filter === "all" ? rows : rows.filter((row) => row.status === filter);
  const countFor = (id: FilterId) =>
    id === "all" ? rows.length : rows.filter((row) => row.status === id).length;

  return (
    <section className={`card ${styles.traceCard}`} aria-labelledby="traces-title">
      <header className={styles.panelHead}>
        <div className={styles.panelHeadText}>
          <h2 className={styles.panelTitle} id="traces-title">
            Live request traces
          </h2>
          <p className={styles.panelNote}>
            Newest first, capped at 14 rows. Rows arrive on a 3 second tick. Select a row for the
            request waterfall and settlement.
          </p>
        </div>
        <div className={styles.traceActions}>
          <button
            type="button"
            className={styles.streamToggle}
            aria-pressed={live}
            onClick={() => setLive((current) => !current)}
          >
            {live ? (
              <PauseIcon size={13} aria-hidden="true" />
            ) : (
              <PlayIcon size={13} aria-hidden="true" />
            )}
            Live stream
          </button>
          <Link className="btn btn-outline" href="/logs">
            View all logs
          </Link>
        </div>
      </header>

      <div className={styles.traceToolbar}>
        <div className={styles.filterTabs} role="group" aria-label="Filter traces by status">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={styles.filterTab}
              aria-pressed={filter === entry.id}
              onClick={() => setFilter(entry.id)}
            >
              {entry.label}
              <span className={styles.filterCount}>{countFor(entry.id)}</span>
            </button>
          ))}
        </div>

        <p className={styles.traceMeta}>
          {visible.length} of {rows.length} rows shown
          {live ? "" : ", stream paused"}
        </p>
      </div>

      {visible.length > 0 ? (
        <div className={styles.tableScroll}>
          <div className={styles.traceGrid}>
            <p className="cg-visually-hidden">
              Request traces. Each row is a button that opens the request waterfall, token split
              and settlement.
            </p>
            <div className={styles.traceHeadRow} aria-hidden="true">
              <span>Time</span>
              <span>Request</span>
              <span>Route</span>
              <span>Model served</span>
              <span>PoP</span>
              <span className={styles.numHead}>TTFT</span>
              <span className={styles.numHead}>Tokens in / out</span>
              <span className={styles.numHead}>Cost</span>
              <span>Status</span>
            </div>

            <div>
              {visible.map((row) => (
                <button
                  key={`${row.id}-${row.time}`}
                  type="button"
                  className={styles.traceRow}
                  onClick={() => setSelected(row)}
                >
                  <span className={`mono ${styles.cellMuted}`}>{row.time}</span>
                  <span className={`mono ${styles.cellId}`}>{row.id}</span>
                  <span className={`mono ${styles.cellRoute}`}>{row.route}</span>
                  <span className={styles.cellModel}>
                    {modelById[row.modelId]?.name ?? row.modelId}
                  </span>
                  <span className={`mono ${styles.cellMuted}`}>{row.pop}</span>
                  <span className={`mono ${styles.cellNum}`}>{ms(row.ttftMs)}</span>
                  <span className={`mono ${styles.cellNum}`}>
                    {grouped(row.tokensIn)} / {grouped(row.tokensOut)}
                  </span>
                  <span className={`mono ${styles.cellNum}`}>{costLabel(row.cost)}</span>
                  <span className={styles.cellStatus}>
                    <StatusChip tone={TONE[row.status]} label={row.status} dot />
                  </span>
                  <span className="cg-visually-hidden">View trace</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>
            {rows.length === 0 ? "No traces yet" : "No traces match this filter"}
          </p>
          <p className={styles.emptyBody}>
            {rows.length === 0
              ? "No request traces have been recorded. Resume the stream and wait for the next row."
              : `Nothing in the current window has status ${filter}. Show all traces, or resume the stream and wait for the next row.`}
          </p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => (rows.length === 0 ? setLive(true) : setFilter("all"))}
          >
            {rows.length === 0 ? "Resume stream" : "Reset filter"}
          </button>
        </div>
      )}

      <TraceDrawer trace={selected} modelById={modelById} onClose={() => setSelected(null)} />
    </section>
  );
}
