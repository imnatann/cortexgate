"use client";

import { useId } from "react";
import { SearchIcon } from "@/components/ui/icons";
import SelectMenu from "@/components/ui/SelectMenu";
import { classNames } from "@/lib/format";
import type { TraceStatus } from "@/lib/data";
import s from "../../app/logs/logs.module.css";

export type StatusFilter = "All" | TraceStatus;

const STATUS_TONE: Record<StatusFilter, "neutral" | "ok" | "info" | "warn" | "err"> = {
  All: "neutral",
  "200 OK": "ok",
  "CACHE HIT": "info",
  FAILOVER: "warn",
  BLOCKED: "err",
};

export interface StatusOption {
  value: StatusFilter;
  count: number;
}

export interface SelectOption {
  value: string;
  label: string;
}

interface TraceFiltersProps {
  query: string;
  onQueryChange: (value: string) => void;
  status: StatusFilter;
  onStatusChange: (value: StatusFilter) => void;
  statusOptions: StatusOption[];
  model: string;
  onModelChange: (value: string) => void;
  modelOptions: SelectOption[];
  pop: string;
  onPopChange: (value: string) => void;
  popOptions: SelectOption[];
  range: string;
  onRangeChange: (value: string) => void;
  rangeOptions: SelectOption[];
  resultCount: number;
  totalCount: number;
  dirty: boolean;
  onReset: () => void;
  onExport: () => void;
  className?: string;
}

export default function TraceFilters({
  query,
  onQueryChange,
  status,
  onStatusChange,
  statusOptions,
  model,
  onModelChange,
  modelOptions,
  pop,
  onPopChange,
  popOptions,
  range,
  onRangeChange,
  rangeOptions,
  resultCount,
  totalCount,
  dirty,
  onReset,
  onExport,
  className,
}: TraceFiltersProps) {
  const queryId = useId().replace(/:/g, "");
  const modelId = useId().replace(/:/g, "");
  const popId = useId().replace(/:/g, "");
  const rangeId = useId().replace(/:/g, "");

  return (
    <section className={classNames(s.filters, className)} aria-label="Trace filters">
      <div className={s.filterBar}>
        <div className={s.searchField}>
          <span className={s.searchIcon} aria-hidden="true">
            <SearchIcon size={14} />
          </span>
          <label className="cg-visually-hidden" htmlFor={queryId}>
            Search by request ID or route
          </label>
          <input
            className={s.searchInput}
            id={queryId}
            type="search"
            value={query}
            placeholder="Search request ID or route"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onQueryChange(event.currentTarget.value)}
          />
        </div>

        <div className={s.selectRow}>
          <div className={s.selectWrap}>
            <label className={s.selectLabel} htmlFor={modelId}>
              Model
            </label>
            <SelectMenu
              id={modelId}
              ariaLabel="Filter by model"
              size="sm"
              minMenuWidth={220}
              options={modelOptions}
              value={model}
              onChange={onModelChange}
            />
          </div>

          <div className={s.selectWrap}>
            <label className={s.selectLabel} htmlFor={popId}>
              PoP
            </label>
            <SelectMenu
              id={popId}
              ariaLabel="Filter by PoP"
              size="sm"
              minMenuWidth={150}
              options={popOptions}
              value={pop}
              onChange={onPopChange}
            />
          </div>

          <div className={s.selectWrap}>
            <label className={s.selectLabel} htmlFor={rangeId}>
              Window
            </label>
            <SelectMenu
              id={rangeId}
              ariaLabel="Filter by window"
              size="sm"
              minMenuWidth={150}
              options={rangeOptions}
              value={range}
              onChange={onRangeChange}
            />
          </div>
        </div>

        <button
          type="button"
          className={s.exportButton}
          onClick={onExport}
          disabled={resultCount === 0}
        >
          Export CSV
        </button>
      </div>

      <div className={s.statusBar}>
        <div className={s.statusTabs} role="group" aria-label="Filter by status">
          {statusOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              className={s.statusTab}
              data-tone={STATUS_TONE[option.value]}
              aria-pressed={status === option.value}
              onClick={() => onStatusChange(option.value)}
            >
              <span className={s.statusDot} aria-hidden="true" />
              <span className={s.statusLabel}>{option.value}</span>
              <span className={s.statusCount} aria-hidden="true">
                {option.count}
              </span>
              <span className="cg-visually-hidden">
                {option.count === 1 ? "1 trace" : `${option.count} traces`}
              </span>
            </button>
          ))}
        </div>

        <div className={s.filterMeta}>
          <p className={s.resultCount} role="status">
            <strong>{resultCount}</strong> of {totalCount} traces
          </p>
          {dirty ? (
            <button type="button" className={s.resetButton} onClick={onReset}>
              Reset filters
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
