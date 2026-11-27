"use client";

import { useId } from "react";
import { SearchIcon } from "@/components/ui/icons";
import { classNames } from "@/lib/format";
import type { TraceStatus } from "@/lib/data";
import s from "../../app/logs/logs.module.css";

export type StatusFilter = "All" | TraceStatus;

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
            <select
              className={s.filterSelect}
              id={modelId}
              value={model}
              onChange={(event) => onModelChange(event.currentTarget.value)}
            >
              {modelOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className={s.selectWrap}>
            <label className={s.selectLabel} htmlFor={popId}>
              PoP
            </label>
            <select
              className={s.filterSelect}
              id={popId}
              value={pop}
              onChange={(event) => onPopChange(event.currentTarget.value)}
            >
              {popOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className={s.selectWrap}>
            <label className={s.selectLabel} htmlFor={rangeId}>
              Window
            </label>
            <select
              className={s.filterSelect}
              id={rangeId}
              value={range}
              onChange={(event) => onRangeChange(event.currentTarget.value)}
            >
              {rangeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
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
              aria-pressed={status === option.value}
              onClick={() => onStatusChange(option.value)}
            >
              {option.value}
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
            {resultCount} of {totalCount} traces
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
