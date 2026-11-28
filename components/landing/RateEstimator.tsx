"use client";

import { useId, useState } from "react";
import { monthlyPlanUsd, type Model } from "@/lib/data";
import { pct, usd } from "@/lib/format";

const VOLUME_PRESETS = [100, 300, 500, 1000];

export default function RateEstimator({ models }: { models: Model[] }) {
  const listRate = models.length
    ? models.reduce((total, model) => total + model.listIn, 0) / models.length
    : 0;
  const poolRate = models.length
    ? models.reduce((total, model) => total + model.poolIn, 0) / models.length
    : 0;
  const volumeId = useId();
  const cacheId = useId();
  const [volumeM, setVolumeM] = useState(300);
  const [cacheHit, setCacheHit] = useState(40);

  const volume = volumeM * 1_000_000;
  const hitShare = cacheHit / 100;
  const listSpend = (volume / 1_000_000) * listRate;
  const effectivePoolRate = poolRate * (1 - hitShare) + poolRate * hitShare * 0.1;
  const poolSpend = (volume / 1_000_000) * effectivePoolRate;
  const monthlySavings = Math.max(0, listSpend - poolSpend);
  const annualSavings = monthlySavings * 12;
  const effectiveDiscount = listSpend > 0 ? (1 - poolSpend / listSpend) * 100 : 0;
  const multiplier = poolSpend > 0 ? listSpend / poolSpend : 1;
  const poolWidth = listSpend > 0 ? (poolSpend / listSpend) * 100 : 0;

  const volPct = ((volumeM - 10) / (1000 - 10)) * 100;
  const cachePct = (cacheHit / 90) * 100;

  return (
    <article className="card lp-card lp-span-5" aria-labelledby="rate-card-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">03 / Marketplace arbitrage</span>
          <h3 className="lp-card-title" id="rate-card-title">
            Pool rate and cache estimator
          </h3>
        </div>
        <div className="lp-rate-presets" role="group" aria-label="Volume presets">
          {VOLUME_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="lp-rate-preset"
              data-active={volumeM === preset ? "true" : "false"}
              onClick={() => setVolumeM(preset)}
            >
              {preset >= 1000 ? "1B" : `${preset}M`}
            </button>
          ))}
        </div>
      </div>

      <div className="lp-sliders">
        <div className="lp-slider">
          <div className="lp-slider-head">
            <label htmlFor={volumeId}>Monthly token volume</label>
            <span className="lp-num">
              {volumeM >= 1000 ? "1B tokens" : `${volumeM}M tokens`}
            </span>
          </div>
          <input
            id={volumeId}
            className="range"
            type="range"
            min={10}
            max={1000}
            step={10}
            value={volumeM}
            style={{
              background: `linear-gradient(90deg, #1B6BFF 0%, #38BDF8 ${volPct}%, #EAE7E1 ${volPct}%)`,
            }}
            onChange={(event) => setVolumeM(Number(event.target.value))}
          />
        </div>

        <div className="lp-slider">
          <div className="lp-slider-head">
            <label htmlFor={cacheId}>Sticky prompt cache hit rate</label>
            <span className="lp-num">{cacheHit}% hits</span>
          </div>
          <input
            id={cacheId}
            className="range"
            type="range"
            min={0}
            max={90}
            step={5}
            value={cacheHit}
            style={{
              background: `linear-gradient(90deg, #F97316 0%, #FBBF24 ${cachePct}%, #EAE7E1 ${cachePct}%)`,
            }}
            onChange={(event) => setCacheHit(Number(event.target.value))}
          />
        </div>
      </div>

      <div className="lp-bars">
        <div className="lp-bar-row">
          <div className="lp-bar-meta">
            <span>Official upstream list spend</span>
            <span className="lp-num">{usd(listSpend, 0)}/mo</span>
          </div>
          <div className="lp-bar-track">
            <div className="lp-bar-fill" style={{ width: "100%" }} />
          </div>
        </div>
        <div className="lp-bar-row">
          <div className="lp-bar-meta">
            <span>CortexGate pool spend</span>
            <span className="lp-num">
              -{usd(monthlySavings, 0)}/mo · {usd(poolSpend, 0)}/mo
            </span>
          </div>
          <div className="lp-bar-track">
            <div
              className="lp-bar-fill"
              data-variant="pool"
              style={{ width: `${Math.max(poolWidth, 1)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="lp-savings">
        <div className="lp-savings-top">
          <div>
            <span className="lp-savings-label">Estimated annual savings</span>
            <span className="lp-savings-value lp-num">{usd(annualSavings, 0)}</span>
          </div>
          <span className="lp-savings-mult">{multiplier.toFixed(1)}× cheaper</span>
        </div>
        <dl className="lp-savings-grid">
          <div>
            <dt>Discount</dt>
            <dd>{pct(effectiveDiscount)} off</dd>
          </div>
          <div>
            <dt>Effective / 1M</dt>
            <dd>{usd(effectivePoolRate, 3)}</dd>
          </div>
          <div>
            <dt>Base fee</dt>
            <dd>{usd(monthlyPlanUsd, 0)} / mo</dd>
          </div>
        </dl>
      </div>

      <p className="lp-card-foot">
        Blended across the current orderbook: {usd(listRate)} per 1M input tokens at list,{" "}
        {usd(poolRate, 3)} at pool. Cached input is charged at 10 percent of the pool rate.
      </p>
    </article>
  );
}
