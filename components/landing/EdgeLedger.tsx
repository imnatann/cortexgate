"use client";

import { useState } from "react";
import Sparkline from "@/components/ui/charts/Sparkline";
import { edgeBadge, pops, traces } from "@/lib/data";
import { ms, pct } from "@/lib/format";

const LEDGER_ROWS = traces.slice(0, 4);

export default function EdgeLedger() {
  const [selected, setSelected] = useState(edgeBadge.pop);
  const activePop = pops.find((pop) => pop.code === selected) ?? pops[0];
  const downtime = activePop.uptime90.map((value) =>
    Number(((1 - value) * 1440).toFixed(2)),
  );

  return (
    <article className="card lp-card lp-span-6" aria-labelledby="edge-card-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">05 / Sub-4ms anycast edge</span>
          <h3 className="lp-card-title" id="edge-card-title">
            Global edge network and live routing ledger
          </h3>
        </div>
      </div>

      <div className="lp-edge-chart">
        <div className="lp-edge-chart-head">
          <span className="lp-edge-city">
            {activePop.code} · {activePop.city}
          </span>
          <span className="lp-edge-readout lp-num">
            P99 {ms(activePop.p99Ms)} · {pct(activePop.uptimePct, 3)} uptime
          </span>
        </div>
        <Sparkline
          points={downtime}
          ariaLabel={`Downtime minutes per day over 90 days at ${activePop.code}`}
          height={56}
        />
        <span className="lp-edge-caption">
          Downtime minutes per day, trailing 90 days
        </span>
      </div>

      <div className="lp-chips" role="group" aria-label="Select an edge point of presence">
        {pops.map((pop) => (
          <button
            key={pop.code}
            type="button"
            className="lp-chip lp-pop-chip"
            aria-pressed={pop.code === selected}
            onClick={() => setSelected(pop.code)}
          >
            {pop.code.slice(0, 3)}
            <span className="lp-pop-ms">{ms(pop.p99Ms)}</span>
          </button>
        ))}
      </div>

      <ul className="lp-ledger">
        {LEDGER_ROWS.map((trace) => (
          <li className="lp-ledger-row" key={trace.id}>
            <span className="lp-ledger-pop">{trace.pop}</span>
            <span className="lp-ledger-route">{trace.route}</span>
            <span className="lp-ledger-ms lp-num">{ms(trace.ttftMs)}</span>
            <span className="lp-ledger-tag" data-status={trace.status}>
              {trace.status}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
