"use client";

import Pagination, { paginateItems } from "@/components/ui/Pagination";

import { useMemo, useState } from "react";
import TraceFilters, {
  type SelectOption,
  type StatusFilter,
  type StatusOption,
} from "@/components/logs/TraceFilters";
import StatusChip from "@/components/ui/StatusChip";
import { ShieldIcon } from "@/components/ui/icons";
import { compactTokens, classNames, ms, pct, usd } from "@/lib/format";
import {
  traceWaterfall,
  type Model,
  type Pop,
  type Trace,
  type TraceStatus,
} from "@/lib/data";
import s from "../../app/logs/logs.module.css";

const STATUS_TONE: Record<TraceStatus, "success" | "info" | "warn" | "danger"> = {
  "200 OK": "success",
  "CACHE HIT": "info",
  FAILOVER: "warn",
  BLOCKED: "danger",
};

interface Stage {
  label: string;
  detail: string;
  ms: number;
  dashed?: boolean;
}

const EDGE_STAGES: Stage[] = [
  { label: "TLS and anycast ingress", detail: "Edge baseline", ms: 2.1 },
  { label: "Guardrail and PII scan", detail: "Rust edge proxy", ms: 1.4 },
];

const RANGE_OPTIONS: SelectOption[] = [
  { value: "all", label: "All retained" },
  { value: "60", label: "Last minute" },
  { value: "180", label: "Last 3 minutes" },
];

const STATUS_VALUES: StatusFilter[] = ["All", "200 OK", "CACHE HIT", "FAILOVER", "BLOCKED"];

function clockSeconds(value: string): number {
  const [hours, minutes, seconds] = value.split(":").map((part) => Number(part));
  return (hours || 0) * 3600 + (minutes || 0) * 60 + (seconds || 0);
}

function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function buildCsv(rows: Trace[], models: Record<string, Model>): string {
  const header = [
    "time",
    "request_id",
    "route",
    "model",
    "pop",
    "ttft_ms",
    "tokens_in",
    "tokens_out",
    "cost_usd",
    "status",
    "note",
  ];
  const body = rows.map((trace) => [
    trace.time,
    trace.id,
    trace.route,
    models[trace.modelId]?.name ?? trace.modelId,
    trace.pop,
    trace.ttftMs,
    trace.tokensIn,
    trace.tokensOut,
    trace.cost.toFixed(6),
    trace.status,
    trace.note ?? "",
  ]);
  return [header, ...body].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function downloadCsv(rows: Trace[], models: Record<string, Model>): void {
  const blob = new Blob([buildCsv(rows, models)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `cortexgate-traces-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function stagesFor(
  trace: Trace,
  modelName: string,
  waterfall: Trace | null,
): { stages: Stage[]; totalMs: number } {
  if (waterfall && trace.id === waterfall.id) {
    return { stages: traceWaterfall.stages, totalMs: traceWaterfall.totalMs };
  }
  const stages: Stage[] = EDGE_STAGES.map((stage, index) =>
    index === 0 ? { ...stage, detail: trace.pop } : stage,
  );
  if (trace.ttftMs > 0) {
    stages.push({
      label: "First token",
      detail: modelName,
      ms: trace.ttftMs,
    });
  }
  return {
    stages,
    totalMs: stages.reduce((sum, stage) => sum + stage.ms, 0),
  };
}

export default function TraceInspector({
  traces,
  models,
  pops,
  initialTraceId,
}: {
  traces: Trace[];
  models: Model[];
  pops: Pop[];
  initialTraceId?: string;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("All");
  const [model, setModel] = useState("all");
  const [pop, setPop] = useState("all");
  const [range, setRange] = useState("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialTraceId && traces.some((trace) => trace.id === initialTraceId)
      ? initialTraceId
      : traces.some((trace) => trace.id === traceWaterfall.id)
        ? traceWaterfall.id
        : (traces[0]?.id ?? ""),
  );
  const [exportNote, setExportNote] = useState("");

  const modelById = useMemo<Record<string, Model>>(
    () => Object.fromEntries(models.map((entry) => [entry.id, entry])),
    [models],
  );
  const waterfall = useMemo(
    () => traces.find((trace) => trace.id === traceWaterfall.id) ?? null,
    [traces],
  );

  const popLabels = useMemo(() => {
    const map = new Map<string, string>();
    pops.forEach((entry) => map.set(entry.code, entry.city));
    return map;
  }, [pops]);

  const newestSeconds = useMemo(
    () => traces.reduce((max, trace) => Math.max(max, clockSeconds(trace.time)), 0),
    [traces],
  );

  const modelOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const options: SelectOption[] = [{ value: "all", label: "All models" }];
    traces.forEach((trace) => {
      if (seen.has(trace.modelId)) return;
      seen.add(trace.modelId);
      options.push({
        value: trace.modelId,
        label: modelById[trace.modelId]?.name ?? trace.modelId,
      });
    });
    return options;
  }, [modelById, traces]);

  const popOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const options: SelectOption[] = [{ value: "all", label: "All PoPs" }];
    traces.forEach((trace) => {
      if (seen.has(trace.pop)) return;
      seen.add(trace.pop);
      options.push({
        value: trace.pop,
        label: `${trace.pop} · ${popLabels.get(trace.pop) ?? "Edge"}`,
      });
    });
    return options;
  }, [popLabels]);

  const scoped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const windowSeconds = range === "all" ? 0 : Number(range);
    return traces.filter((trace) => {
      if (model !== "all" && trace.modelId !== model) return false;
      if (pop !== "all" && trace.pop !== pop) return false;
      if (windowSeconds > 0 && clockSeconds(trace.time) < newestSeconds - windowSeconds) {
        return false;
      }
      if (!needle) return true;
      const modelName = modelById[trace.modelId]?.name ?? trace.modelId;
      return [trace.id, trace.route, modelName, trace.pop, trace.status].some((field) =>
        field.toLowerCase().includes(needle),
      );
    });
  }, [model, modelById, newestSeconds, pop, query, range, traces]);

  const rows = useMemo(
    () => (status === "All" ? scoped : scoped.filter((trace) => trace.status === status)),
    [scoped, status],
  );

  const statusOptions = useMemo<StatusOption[]>(
    () =>
      STATUS_VALUES.map((value) => ({
        value,
        count:
          value === "All"
            ? scoped.length
            : scoped.filter((trace) => trace.status === value).length,
      })),
    [scoped],
  );

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const filterSig = `${query}|${status}|${model}|${pop}|${range}|${rows.length}|${rows[0]?.id ?? ""}`;
  const [lastFilterSig, setLastFilterSig] = useState(filterSig);
  if (lastFilterSig !== filterSig) {
    setLastFilterSig(filterSig);
    setPage(1);
  }
  const paged = paginateItems(rows, page, pageSize);
  const active = rows.find((trace) => trace.id === selectedId) ?? rows[0] ?? null;

  const dirty =
    query !== "" || status !== "All" || model !== "all" || pop !== "all" || range !== "all";

  function resetFilters() {
    setQuery("");
    setStatus("All");
    setModel("all");
    setPop("all");
    setRange("all");
  }

  function handleExport() {
    if (rows.length === 0) return;
    downloadCsv(rows, modelById);
    setExportNote(`Exported ${rows.length} ${rows.length === 1 ? "trace" : "traces"} as CSV`);
  }

  const activeModel = active ? modelById[active.modelId] : undefined;
  const activeModelName = active
    ? (activeModel?.name ?? active.modelId)
    : "";
  const { stages, totalMs } = active
    ? stagesFor(active, activeModelName, waterfall)
    : { stages: [] as Stage[], totalMs: 0 };

  const isWaterfall = active !== null && waterfall !== null && active.id === waterfall.id;
  const listCost =
    active && activeModel
      ? (active.tokensIn * activeModel.listIn + active.tokensOut * activeModel.listOut) / 1e6
      : 0;
  const cachedTokens = isWaterfall ? traceWaterfall.tokens.cached : 0;
  const billed = active !== null && active.cost > 0;
  const savedPct = listCost > 0 && active ? (1 - active.cost / listCost) * 100 : 0;
  const maxStageMs = stages.reduce((max, stage) => Math.max(max, stage.ms), 0);
  const statusLabel = active
    ? isWaterfall
      ? traceWaterfall.statusLabel
      : active.status === "FAILOVER"
        ? "FAILOVER RECOVERED"
        : active.status
    : "";

  return (
    <div className={s.page}>
      <TraceFilters
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setExportNote("");
        }}
        status={status}
        onStatusChange={setStatus}
        statusOptions={statusOptions}
        model={model}
        onModelChange={setModel}
        modelOptions={modelOptions}
        pop={pop}
        onPopChange={setPop}
        popOptions={popOptions}
        range={range}
        onRangeChange={setRange}
        rangeOptions={RANGE_OPTIONS}
        resultCount={rows.length}
        totalCount={traces.length}
        dirty={dirty}
        onReset={resetFilters}
        onExport={handleExport}
      />

      <p className="cg-visually-hidden" role="status" aria-live="polite">
        {exportNote}
      </p>

      <div className={s.split}>
        <section className={s.tableCard} aria-labelledby="traces-heading">
          <header className={s.cardHead}>
            <h2 className={s.cardTitle} id="traces-heading">
              Request traces
            </h2>
            <p className={s.cardNote}>Metadata only, bodies purged</p>
          </header>

          {rows.length === 0 ? (
            <div className={s.empty}>
              <h3 className={s.emptyTitle}>No traces match these filters</h3>
              <p className={s.emptyText}>
                Widen the window or clear the status, model and PoP filters to see retained
                requests.
              </p>
              <button type="button" className="btn btn-outline" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          ) : (
            <div className={s.tableWrap}>
              <table className={classNames("table", s.traceTable)}>
                <caption className="cg-visually-hidden">
                  Retained request traces. Select a request ID to open its waterfall.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Request ID</th>
                    <th scope="col">Route / model</th>
                    <th scope="col">PoP</th>
                    <th scope="col" className="num">
                      TTFT
                    </th>
                    <th scope="col" className="num">
                      Tokens in / out
                    </th>
                    <th scope="col" className="num">
                      Cost
                    </th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((trace) => {
                    const selected = active !== null && trace.id === active.id;
                    return (
                      <tr
                        key={trace.id}
                        className={selected ? s.rowSelected : undefined}
                        onClick={() => {
                          setSelectedId(trace.id);
                          setExportNote("");
                        }}
                      >
                        <td className="mono">{trace.time}</td>
                        <td>
                          <button
                            type="button"
                            className={s.traceButton}
                            aria-pressed={selected}
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedId(trace.id);
                              setExportNote("");
                            }}
                          >
                            {trace.id}
                            <span className="cg-visually-hidden">
                              {selected ? ", opened" : ", open waterfall"}
                            </span>
                          </button>
                        </td>
                        <td>
                          <span className={s.modelCell}>
                            <span className={s.modelName}>
                              {modelById[trace.modelId]?.name ?? trace.modelId}
                            </span>
                            <span className={s.modelRoute}>{trace.route}</span>
                          </span>
                        </td>
                        <td className="mono">{trace.pop}</td>
                        <td className="num mono">{ms(trace.ttftMs)}</td>
                        <td className="num mono">
                          {compactTokens(trace.tokensIn)} / {compactTokens(trace.tokensOut)}
                        </td>
                        <td className="num mono">{usd(trace.cost, 6)}</td>
                        <td>
                          <StatusChip
                            tone={STATUS_TONE[trace.status]}
                            label={trace.status}
                            dot
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={paged.page}
            pageSize={paged.pageSize}
            totalItems={paged.totalItems}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            pageSizeOptions={[15, 25, 50, 100]}
            itemLabel="traces"
          />
        </section>

        <section className={s.inspectorCard} aria-labelledby="inspector-heading">
          {active ? (
            <div className={s.inspector}>
              <header className={s.inspectorHead}>
                <div>
                  <h2 className={s.inspectorTitle} id="inspector-heading">
                    Trace waterfall · <code>{active.id}</code>
                  </h2>
                  <p className={s.inspectorSub}>
                    {active.time} · {active.route} · {active.pop}
                  </p>
                </div>
                <StatusChip
                  tone={STATUS_TONE[active.status]}
                  label={statusLabel}
                  dot
                />
              </header>

              <div className={s.inspectorBody}>
                <div className={s.waterfall} role="group" aria-label="Stage timing">
                  {stages.map((stage) => {
                    const width = maxStageMs > 0 ? Math.max(4, (stage.ms / maxStageMs) * 100) : 4;
                    return (
                      <div className={s.stage} key={`${stage.label}-${stage.ms}`}>
                        <div className={s.stageTop}>
                          <span className={s.stageLabel}>{stage.label}</span>
                          <span className={s.stageMs}>{stage.ms.toFixed(1)}ms</span>
                        </div>
                        <span className={s.barTrack}>
                          <span
                            className={classNames(s.bar, stage.dashed ? s.barDashed : undefined)}
                            style={{ width: `${width}%` }}
                          />
                        </span>
                        <p className={s.stageDetail}>{stage.detail}</p>
                      </div>
                    );
                  })}
                  <div className={s.totalRow}>
                    <span className={s.totalLabel}>Total observed</span>
                    <span className={s.totalValue}>{totalMs.toFixed(1)}ms</span>
                  </div>
                </div>

                {active.note ? (
                  <p className={s.noteLine}>{active.note}</p>
                ) : null}

                <div className={s.breakdown}>
                  <p className={s.breakdownHead}>Token and settlement</p>
                  <dl className={s.breakdownList} aria-label="Token and settlement breakdown">
                    <div className={s.breakdownRow}>
                      <dt>Input tokens</dt>
                      <dd>{compactTokens(active.tokensIn)}</dd>
                    </div>
                    {cachedTokens > 0 || isWaterfall ? (
                      <div className={s.breakdownRow}>
                        <dt>
                          Cached input
                          <span className={s.breakdownHint}>90% off</span>
                        </dt>
                        <dd>{compactTokens(cachedTokens)}</dd>
                      </div>
                    ) : null}
                    <div className={s.breakdownRow}>
                      <dt>Output tokens</dt>
                      <dd>{compactTokens(active.tokensOut)}</dd>
                    </div>
                    {billed ? (
                      <>
                        <div className={s.breakdownRow}>
                          <dt>Official list equivalent</dt>
                          <dd>{usd(listCost, 6)}</dd>
                        </div>
                        <div className={s.breakdownRow}>
                          <dt>Actual pool charge</dt>
                          <dd>{usd(active.cost, 6)}</dd>
                        </div>
                        <div className={classNames(s.breakdownRow, s.breakdownStrong)}>
                          <dt>Net saved</dt>
                          <dd>{pct(savedPct)}</dd>
                        </div>
                      </>
                    ) : (
                      <div className={classNames(s.breakdownRow, s.breakdownStrong)}>
                        <dt>Charge</dt>
                        <dd>None, rejected</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <p className={s.settleNote}>
                  {billed
                    ? `Settled at pool rates for ${activeModelName}. Savings compare the same token counts at published list prices.`
                    : "The guardrail rejected this request before model dispatch, so no tokens were billed."}
                </p>
              </div>

              <p className={s.attestation}>
                <span className={s.attestationIcon} aria-hidden="true">
                  <ShieldIcon size={14} />
                </span>
                {isWaterfall
                  ? traceWaterfall.attestation
                  : "Zero data retention active. Prompt and completion bodies were purged from volatile RAM when the response closed. Only this metadata row remains."}
              </p>
            </div>
          ) : (
            <div className={s.inspector}>
              <header className={s.inspectorHead}>
                <h2 className={s.inspectorTitle} id="inspector-heading">
                  Trace waterfall
                </h2>
              </header>
              <div className={s.inspectorEmpty}>
                <h3 className={s.emptyTitle}>No trace to inspect</h3>
                <p className={s.emptyText}>
                  Adjust the filters until at least one request is visible, then select its ID.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
