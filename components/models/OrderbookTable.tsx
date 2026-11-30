"use client";

import Pagination, { paginateItems } from "@/components/ui/Pagination";
import SelectMenu from "@/components/ui/SelectMenu";

import Link from "next/link";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import CopyButton from "@/components/ui/CopyButton";
import Toggle from "@/components/ui/Toggle";
import { PlayIcon, SearchIcon } from "@/components/ui/icons";
import type { Model } from "@/lib/data";
import { classNames, ms, usd } from "@/lib/format";
import ModelInspector from "./ModelInspector";
import styles from "../../app/models/models.module.css";

type FilterId = "all" | "coding" | "reasoning" | "fastest" | "open" | "long" | "vision";
type SortId = "rate" | "ttft" | "liquidity" | "name";

interface FilterDef {
  id: FilterId;
  label: string;
  match: (model: Model) => boolean;
}

const FILTERS: FilterDef[] = [
  { id: "all", label: "All", match: () => true },
  { id: "coding", label: "Coding", match: (model) => model.category === "Coding" },
  { id: "reasoning", label: "Reasoning", match: (model) => model.category === "Reasoning" },
  {
    id: "fastest",
    label: "Fastest TTFT",
    match: (model) => model.category === "Fastest TTFT" || model.ttftMs <= 95,
  },
  { id: "open", label: "Open weights", match: (model) => model.tags.includes("OPEN WEIGHTS") },
  { id: "long", label: "200K+ context", match: (model) => model.context >= 200000 },
  { id: "vision", label: "Vision", match: (model) => model.tags.includes("VISION") },
];

const SORTS: Array<{ id: SortId; label: string }> = [
  { id: "rate", label: "Lowest pool rate" },
  { id: "ttft", label: "Fastest TTFT" },
  { id: "liquidity", label: "Highest liquidity" },
  { id: "name", label: "Name" },
];

const DEFAULT_MODEL_ID = "anthropic/claude-3.7-sonnet";

function formatInt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function matchesQuery(model: Model, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = [
    model.id,
    model.name,
    model.provider,
    model.family,
    model.category,
    model.cache,
    ...model.tags,
    ...(model.tags.includes("TOOLS") ? ["tool-use"] : []),
    ...model.surfaces,
  ]
    .join(" ")
    .toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export default function OrderbookTable({ models }: { models: Model[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [sort, setSort] = useState<SortId>("rate");
  const [showListPrice, setShowListPrice] = useState(false);
  const [selectedId, setSelectedId] = useState(DEFAULT_MODEL_ID);
  const rowButtons = useRef<Array<HTMLButtonElement | null>>([]);

  const modelById = useMemo<Record<string, Model>>(
    () => Object.fromEntries(models.map((model) => [model.id, model])),
    [models],
  );
  const tokens = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const activeFilter = FILTERS.find((entry) => entry.id === filter) ?? FILTERS[0];

  const visible = useMemo(() => {
    const rows = models.filter(
      (model) => activeFilter.match(model) && matchesQuery(model, tokens),
    );
    const sorted = [...rows];
    sorted.sort((a, b) => {
      if (sort === "ttft") return a.ttftMs - b.ttftMs || a.name.localeCompare(b.name);
      if (sort === "liquidity") return b.nodes - a.nodes || a.name.localeCompare(b.name);
      if (sort === "name") return a.name.localeCompare(b.name);
      return a.poolIn - b.poolIn || a.name.localeCompare(b.name);
    });
    return sorted;
  }, [activeFilter, models, sort, tokens]);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const selectedModel = modelById[selectedId] ?? models[0];
  const maxNodes = Math.max(...models.map((model) => model.nodes));
  const filtersActive = query.trim().length > 0 || filter !== "all";
  const filterSig = `${query}|${filter}|${visible.length}|${visible[0]?.id ?? ""}`;
  const [lastFilterSig, setLastFilterSig] = useState(filterSig);
  if (lastFilterSig !== filterSig) {
    setLastFilterSig(filterSig);
    setPage(1);
  }
  const paged = paginateItems(visible, page, pageSize);

  function resetFilters() {
    setQuery("");
    setFilter("all");
    setPage(1);
  }

  function moveFocus(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    if (visible.length === 0) return;
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowDown") next = (index + 1) % visible.length;
    if (event.key === "ArrowUp") next = (index - 1 + visible.length) % visible.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = visible.length - 1;
    rowButtons.current[next]?.focus();
  }

  return (
    <div className={styles.workspace}>
      <section className={styles.tablePanel} aria-labelledby="orderbook-heading">
        <h2 className="cg-visually-hidden" id="orderbook-heading">
          Pool orderbook
        </h2>
        <p className="cg-visually-hidden" role="status">
          {selectedModel.name} selected
        </p>

        <div className={styles.toolbar}>
          <div className={styles.toolbarRow}>
            <div className={styles.searchWrap}>
              <span className={styles.searchIcon} aria-hidden="true">
                <SearchIcon size={14} />
              </span>
              <label className="cg-visually-hidden" htmlFor="model-search">
                Filter models
              </label>
              <input
                className={classNames("input", styles.searchInput)}
                id="model-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter by model, provider, or capability"
                autoComplete="off"
              />
            </div>

            <div className={styles.controls}>
              <div className={styles.sortField}>
                <label className={styles.sortLabel} htmlFor="model-sort">
                  Sort
                </label>
                <SelectMenu
                  id="model-sort"
                  ariaLabel="Sort models"
                  size="sm"
                  align="end"
                  minMenuWidth={185}
                  className={styles.sortSelect}
                  value={sort}
                  onChange={(val) => setSort(val as SortId)}
                  options={SORTS.map((entry) => ({
                    value: entry.id,
                    label: entry.label,
                  }))}
                />
              </div>
              <div className={styles.priceToggle}>
                <Toggle
                  checked={showListPrice}
                  onChange={setShowListPrice}
                  label="Official list price"
                />
              </div>
            </div>
          </div>

          <div className={styles.filterGroup} role="group" aria-label="Filter by category">
            {FILTERS.map((entry) => {
              const count = models.filter(entry.match).length;
              const active = entry.id === filter;
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={classNames(styles.filterChip, active && styles.filterChipActive)}
                  aria-pressed={active}
                  onClick={() => setFilter(entry.id)}
                >
                  <span>{entry.label}</span>
                  <span className={styles.filterCount}>{count}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.resultRow}>
            <p className={styles.resultCount} role="status" aria-live="polite">
              {visible.length} of {models.length} pools{filtersActive ? " in view" : ""}
            </p>
            <div className={styles.resultActions}>
              {filtersActive ? (
                <button type="button" className={styles.resetButton} onClick={resetFilters}>
                  Clear filters
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No models match these filters</p>
            <p className={styles.emptyText}>
              Try a provider name such as anthropic, a capability such as vision, or reset the
              category filter.
            </p>
            <button type="button" className="btn btn-outline" onClick={resetFilters}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className={classNames("table-wrap", styles.tableScroll)}>
            <table className={classNames("table", styles.table)}>
              <caption className="cg-visually-hidden">
                Model orderbook with pool liquidity and clearing rates per million tokens.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Model and ID</th>
                  <th scope="col" className="num">
                    Liquidity
                  </th>
                  <th scope="col" className="num">
                    TTFT / speed
                  </th>
                  <th scope="col" className="num">
                    <span className={styles.rateHeadLong}>Input / output per 1M</span>
                    <span className={styles.rateHeadShort}>Per 1M</span>
                  </th>
                  <th scope="col" className={styles.actionsHead}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {paged.items.map((model, localIndex) => {
                  const index = paged.startIndex + localIndex;
                  const selected = model.id === selectedModel.id;
                  const depth = Math.max(4, Math.round((model.nodes / maxNodes) * 100));
                  return (
                    <tr
                      key={model.id}
                      data-selected={selected ? "true" : "false"}
                      onClick={() => setSelectedId(model.id)}
                    >
                      <td className={styles.modelCell}>
                        <button
                          type="button"
                          ref={(node) => {
                            rowButtons.current[index] = node;
                          }}
                          className={styles.selectButton}
                          aria-current={selected ? "true" : undefined}
                          onClick={() => setSelectedId(model.id)}
                          onKeyDown={(event) => moveFocus(index, event)}
                        >
                          <span className={styles.modelLine}>
                            <span className={styles.modelName}>{model.name}</span>
                            <span className={styles.modelId}>{model.id}</span>
                          </span>
                          <span className={styles.tagRow}>
                            {model.tags.map((tag) => (
                              <span className={styles.tag} key={tag}>
                                {tag}
                              </span>
                            ))}
                          </span>
                        </button>
                      </td>
                      <td className={classNames("num", styles.liquidityCell)}>
                        <span className={styles.liquidityStack}>
                          <span className={styles.depthBar} aria-hidden="true">
                            <span className={styles.depthFill} style={{ width: `${depth}%` }} />
                          </span>
                          <span className={styles.nodeCount}>
                            {formatInt(model.nodes)}
                            <span className={styles.nodeUnit}>
                              {" servers"}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className={classNames("num", styles.speedCell)}>
                        <span className={styles.speedValue}>{ms(model.ttftMs)}</span>
                        <span className={styles.speedNote}>{model.speed} t/s</span>
                      </td>
                      <td className={classNames("num", styles.rateCell)}>
                        <span className={styles.rateInner}>
                          <span className={styles.rateStack}>
                            {showListPrice ? (
                              <span className={styles.listPrice}>
                                {usd(model.listIn)} / {usd(model.listOut)}
                              </span>
                            ) : null}
                            <span className={styles.poolRate}>
                              {usd(model.poolIn)} / {usd(model.poolOut)}
                            </span>
                          </span>
                          <span className={styles.discountTag}>
                            -{Math.round(model.discount)}%
                          </span>
                        </span>
                      </td>
                      <td className={styles.actionsCell}>
                        <div className={styles.quickActions}>
                          <Link
                            className={styles.iconLink}
                            href={`/playground#model=${encodeURIComponent(model.id)}`}
                            aria-label={`Open ${model.name} in playground`}
                          >
                            <PlayIcon size={13} />
                          </Link>
                          <CopyButton
                            value={model.id}
                            label="Copy ID"
                            variant="outline"
                          />
                        </div>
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
          pageSizeOptions={[10, 15, 25]}
          itemLabel="models"
        />
      </section>

      <aside className={styles.inspectorCol} aria-label="Model inspector">
        <ModelInspector model={selectedModel} />
      </aside>
    </div>
  );
}
