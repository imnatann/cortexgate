"use client";

import { useId, useState } from "react";
import InlineNotice from "@/components/ui/InlineNotice";
import Pagination, { paginateItems } from "@/components/ui/Pagination";
import type { PublisherNode } from "@/lib/data";
import { classNames, pct, usd } from "@/lib/format";
import styles from "@/app/publisher/publisher.module.css";

interface NodeTableProps {
  nodes: PublisherNode[];
  action: (formData: FormData) => Promise<void>;
}

/* Health bars are read against the 95% routing floor, not zero. */
const HEALTH_FLOOR = 95;

export default function NodeTable({ nodes, action }: NodeTableProps) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const searchId = useId();

  const rows = nodes.filter((node: PublisherNode) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      node.alias.toLowerCase().includes(needle) ||
      node.region.toLowerCase().includes(needle) ||
      node.models.some((model) => model.toLowerCase().includes(needle))
    );
  });
  const paged = paginateItems(rows, page, pageSize);

  return (
    <section className={styles.nodeCard} aria-labelledby="nodes-heading">
      <div className={styles.nodeHead}>
        <div>
          <h2 className={styles.cardTitle} id="nodes-heading">
            Connected capacity servers
          </h2>
          <p className={styles.cardSub}>
            Pause a server to stop routing. Changes apply immediately in this console.
          </p>
        </div>
        <div className={styles.nodeFilter}>
          <label className="cg-visually-hidden" htmlFor={searchId}>
            Filter servers by alias, region or model
          </label>
          <input
            className="input"
            id={searchId}
            type="search"
            placeholder="Filter alias, region, model"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>No capacity servers are connected.</p>
          <p className={styles.emptyBody}>
            Servers appear here once they are registered to this publisher account.
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>No server matches that filter.</p>
          <p className={styles.emptyBody}>
            Clear the search to see all {nodes.length} capacity machines again.
          </p>
          <button type="button" className="btn btn-outline" onClick={() => setQuery("")}>
            Clear filter
          </button>
        </div>
      ) : (
        <div className={classNames("table-wrap", styles.tableWrap)}>
          <table className={classNames("table", styles.nodeTable)}>
            <caption className="cg-visually-hidden">
              Capacity servers with alias, region, exposed models, clearing rate, P95 time to first
              token, 24 hour earnings, health and a pause control.
            </caption>
            <thead>
              <tr>
                <th scope="col">Server and region</th>
                <th scope="col">Models exposed</th>
                <th scope="col" className="num">
                  Clearing rate
                </th>
                <th scope="col" className="num">
                  P95 TTFT
                </th>
                <th scope="col" className="num">
                  24h earned
                </th>
                <th scope="col">Health</th>
                <th scope="col">Routing</th>
              </tr>
            </thead>
            <tbody>
              {paged.items.map((node) => {
                const active = node.active;
                return (
                  <tr key={node.id} data-paused={active ? undefined : "true"}>
                    <td>
                      <span className={styles.aliasCell}>
                        <span className={styles.alias}>{node.alias}</span>
                        <span className={styles.regionTag}>
                          {node.region} · {node.pop}
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className={styles.models}>{node.models.join(", ")}</span>
                    </td>
                    <td className={classNames("num", styles.rate)}>{`${usd(node.rate)} / 1M`}</td>
                    <td className={classNames("num", styles.rate)}>{`${node.ttftMs}ms`}</td>
                    <td className="num">
                      <span className={styles.earned}>{`+${usd(node.earned24h)}`}</span>
                    </td>
                    <td>
                      <div
                        className={styles.healthCell}
                        data-tone={node.healthPct >= 99.5 ? "ok" : "warn"}
                      >
                        <span className={styles.healthTrack} aria-hidden="true">
                          <span
                            className={styles.healthFill}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(
                                  0,
                                  ((node.healthPct - HEALTH_FLOOR) / (100 - HEALTH_FLOOR)) * 100,
                                ),
                              ).toFixed(2)}%`,
                            }}
                          />
                        </span>
                        <span className={styles.healthValue}>{pct(node.healthPct, 1)}</span>
                      </div>
                    </td>
                    <td>
                      <form action={action}>
                        <input type="hidden" name="nodeId" value={node.id} />
                        <button
                          type="submit"
                          name="active"
                          value={active ? "false" : "true"}
                          className={styles.switch}
                          data-active={active ? "true" : "false"}
                          aria-pressed={active}
                          aria-label={`Routing for ${node.alias}`}
                        >
                          <span className={styles.switchTrack} aria-hidden="true" />
                        </button>
                      </form>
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
        pageSizeOptions={[8, 10, 24]}
        itemLabel="nodes"
      />

      <div className={styles.nodeFoot}>
        <InlineNotice tone="info" title="Pause is a routing change, not a disconnect">
          A paused server keeps its registration and earnings history. Traffic is redistributed to
          the remaining healthy machines in the same region pool.
        </InlineNotice>
      </div>
    </section>
  );
}
