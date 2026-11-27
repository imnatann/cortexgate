"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Model } from "@/lib/data";
import { ms, pct, usd } from "@/lib/format";
import { group } from "./format";

type FilterId = "all" | "fastest" | "cheap" | "reasoning" | "open";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "fastest", label: "Fastest" },
  { id: "cheap", label: "Lowest cost" },
  { id: "reasoning", label: "Reasoning" },
  { id: "open", label: "Open weights" },
];

export default function Orderbook({ models }: { models: Model[] }) {
  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let next = models.slice(0, 6).filter((model) => {
      if (!needle) return true;
      return (
        model.name.toLowerCase().includes(needle) ||
        model.family.toLowerCase().includes(needle) ||
        model.provider.toLowerCase().includes(needle)
      );
    });

    if (filter === "fastest") {
      next = next.filter((model) => model.category === "Fastest TTFT");
    } else if (filter === "cheap") {
      next = [...next].sort((a, b) => a.poolIn - b.poolIn);
    } else if (filter === "reasoning") {
      next = next.filter((model) => model.category === "Reasoning");
    } else if (filter === "open") {
      next = next.filter((model) => model.tags.includes("OPEN WEIGHTS"));
    }

    return next;
  }, [filter, models, query]);

  return (
    <article className="card lp-card lp-span-7" aria-labelledby="orderbook-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">04 / Live marketplace orderbook</span>
          <h3 className="lp-card-title" id="orderbook-title">
            Pooled frontier model rates
          </h3>
        </div>
      </div>

      <div className="lp-orderbook-tools">
        <div className="lp-chips" role="group" aria-label="Filter models">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="lp-chip"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="lp-search">
          <span className="cg-visually-hidden">Search models</span>
          <input
            className="input lp-search-input"
            type="search"
            placeholder="Search models"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      <div
        className="table-wrap lp-orderbook-wrap"
        role="region"
        aria-label="Model orderbook"
        tabIndex={0}
      >
        <table className="table">
          <caption className="cg-visually-hidden">
            Pool rates for frontier models, with pool node counts, time to first token and
            discount against official list rates.
          </caption>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col" className="num">
                Pool nodes
              </th>
              <th scope="col" className="num">
                TTFT
              </th>
              <th scope="col" className="num">
                Pool rate / 1M
              </th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <span className="lp-empty">
                    No model matches that search and filter.{" "}
                    <button
                      type="button"
                      className="lp-inline-link"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                    >
                      Reset the filters
                    </button>
                  </span>
                </td>
              </tr>
            ) : (
              rows.map((model) => (
                <tr key={model.id}>
                  <td className="mono">
                    <span className="lp-model-name">{model.name}</span>
                    <span className="lp-model-family">{model.family}</span>
                  </td>
                  <td className="num mono">{group(model.nodes)}</td>
                  <td className="num mono">{ms(model.ttftMs)}</td>
                  <td className="num">
                    <span className="lp-rate">
                      <s className="lp-rate-list">{usd(model.listIn)}</s>
                      <strong className="lp-rate-pool">{usd(model.poolIn)}</strong>
                      <span className="badge">-{pct(model.discount)}</span>
                    </span>
                  </td>
                  <td>
                    <Link
                      href="/playground"
                      className="lp-test-link"
                      aria-label={`Test ${model.name} in the playground`}
                    >
                      Test
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="lp-card-foot">
        Rates are input-token clearing prices per 1M. Output rates and full context limits are in
        the model orderbook.
      </p>
    </article>
  );
}
