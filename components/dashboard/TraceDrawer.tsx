"use client";

import Drawer from "@/components/ui/Drawer";
import StatusChip from "@/components/ui/StatusChip";
import { type Model, type Trace, type TraceStatus } from "@/lib/data";
import { ms, pct, usd } from "@/lib/format";
import styles from "@/app/dashboard/dashboard.module.css";

const TONE: Record<TraceStatus, "success" | "info" | "warn" | "danger"> = {
  "200 OK": "success",
  "CACHE HIT": "info",
  FAILOVER: "warn",
  BLOCKED: "danger",
};

function grouped(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

interface TraceDrawerProps {
  trace: Trace | null;
  modelById: Record<string, Model>;
  onClose: () => void;
}

export default function TraceDrawer({ trace, modelById, onClose }: TraceDrawerProps) {
  const model = trace ? modelById[trace.modelId] : undefined;

  const ttftMs = trace?.ttftMs ?? 0;
  const streamMs = trace && model ? (trace.tokensOut / model.speed) * 1000 : 0;
  const totalMs = ttftMs + streamMs;
  const span = totalMs > 0 ? totalMs : 1;

  const cachedTokens =
    trace && trace.status === "CACHE HIT" ? Math.round(trace.tokensIn * 0.9) : 0;
  const poolCost = trace?.cost ?? 0;
  const listCost =
    trace && model
      ? (trace.tokensIn / 1_000_000) * model.listIn +
        (trace.tokensOut / 1_000_000) * model.listOut
      : 0;
  const savedPct = listCost > 0 ? ((listCost - poolCost) / listCost) * 100 : 0;

  return (
    <Drawer
      open={trace !== null}
      onClose={onClose}
      title={trace?.id ?? "Request"}
      subtitle={
        trace ? `${trace.time} · ${trace.route} · ${trace.pop}` : undefined
      }
      width={520}
    >
      {trace ? (
        <div className={styles.drawerBody}>
          <div className={styles.drawerStatusRow}>
            <StatusChip tone={TONE[trace.status]} label={trace.status} dot />
            <span className={styles.drawerModel}>
              {model?.name ?? trace.modelId}
              <span className="mono"> {trace.modelId}</span>
            </span>
          </div>

          {trace.note ? <p className={styles.drawerNote}>{trace.note}</p> : null}

          <section className={styles.drawerSection} aria-labelledby="waterfall-title">
            <h3 className={styles.drawerSectionTitle} id="waterfall-title">
              Request waterfall
            </h3>

            <div className={styles.waterfallBar} aria-hidden="true">
              <span
                className={styles.waterfallTtft}
                style={{ width: `${(ttftMs / span) * 100}%` }}
              />
              <span
                className={styles.waterfallStream}
                style={{ width: `${(streamMs / span) * 100}%` }}
              />
            </div>

            <dl className={styles.waterfallRows}>
              <div className={styles.waterfallRow}>
                <dt>TTFT</dt>
                <dd className={styles.waterfallTrack}>
                  <span
                    className={styles.waterfallFillTtft}
                    style={{ width: `${(ttftMs / span) * 100}%` }}
                  />
                </dd>
                <dd className={`${styles.waterfallValue} mono`}>{ms(ttftMs)}</dd>
              </div>
              <div className={styles.waterfallRow}>
                <dt>Stream</dt>
                <dd className={styles.waterfallTrack}>
                  <span
                    className={styles.waterfallFillStream}
                    style={{ width: `${(streamMs / span) * 100}%` }}
                  />
                </dd>
                <dd className={`${styles.waterfallValue} mono`}>{ms(streamMs)}</dd>
              </div>
              <div className={styles.waterfallRow}>
                <dt>Total</dt>
                <dd className={styles.waterfallTrack}>
                  <span className={styles.waterfallFillTotal} style={{ width: "100%" }} />
                </dd>
                <dd className={`${styles.waterfallValue} mono`}>{ms(totalMs)}</dd>
              </div>
            </dl>
            <p className={styles.drawerFine}>
              Stream time is output tokens at {model ? model.speed : 0} tokens per second on{" "}
              {model?.name ?? trace.modelId}.
            </p>
          </section>

          <section className={styles.drawerSection} aria-labelledby="tokens-title">
            <h3 className={styles.drawerSectionTitle} id="tokens-title">
              Token split
            </h3>
            <dl className={styles.drawerKv}>
              <div>
                <dt>Input</dt>
                <dd className="mono">{grouped(trace.tokensIn)}</dd>
              </div>
              <div>
                <dt>Output</dt>
                <dd className="mono">{grouped(trace.tokensOut)}</dd>
              </div>
              <div>
                <dt>Cached</dt>
                <dd className="mono">{grouped(cachedTokens)}</dd>
              </div>
            </dl>
            <p className={styles.drawerFine}>
              Cache hits serve 90 percent of input from the sticky cache at the discounted rate.
            </p>
          </section>

          <section className={styles.drawerSection} aria-labelledby="settlement-title">
            <h3 className={styles.drawerSectionTitle} id="settlement-title">
              Settlement
            </h3>
            <dl className={styles.drawerKv}>
              <div>
                <dt>Pool cost</dt>
                <dd className="mono">{usd(poolCost, 6)}</dd>
              </div>
              <div>
                <dt>List cost</dt>
                <dd className="mono">{usd(listCost, 6)}</dd>
              </div>
              <div>
                <dt>Saved vs list</dt>
                <dd className={`mono ${styles.drawerSaved}`}>{pct(savedPct, 1)}</dd>
              </div>
            </dl>
            <p className={styles.drawerFine}>
              List cost uses the published input and output rates for {model?.name ?? "this model"}.
            </p>
          </section>

          <p className={styles.drawerPrivacy}>
            Prompt and response bodies are not retained. This record holds token counts, timings
            and settlement only.
          </p>
        </div>
      ) : null}
    </Drawer>
  );
}
