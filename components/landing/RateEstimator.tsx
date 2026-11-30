"use client";

import { useId, useState } from "react";
import SilkCanvas from "@/components/ui/SilkCanvas";
import { type Model } from "@/lib/data";

const VOLUME_PRESETS = [100, 300, 1000];

export default function RateEstimator({ models }: { models: Model[] }) {
  const listRate = models.length
    ? models.reduce((total, model) => total + model.listIn, 0) / models.length
    : 1.376;
  const poolRate = models.length
    ? models.reduce((total, model) => total + model.poolIn, 0) / models.length
    : 0.277;

  const volumeId = useId();
  const cacheId = useId();
  const [volumeM, setVolumeM] = useState(300);
  const [cacheHit, setCacheHit] = useState(40);

  const hitShare = cacheHit / 100;
  const listMo = volumeM * listRate;
  const poolMo = volumeM * poolRate * (1 - hitShare * 0.9);
  const annualSavings = Math.max(0, (listMo - poolMo) * 12);
  const multiplier = listMo / Math.max(0.01, poolMo);

  return (
    <article className="cg-card lp-card-pad" aria-labelledby="rate-card-title">
      <div>
        <div className="lp-card-header">
          <div>
            <p className="lp-kicker">03 / Marketplace arbitrage</p>
            <h2 className="lp-card-h2" id="rate-card-title">
              Pool rate and cache estimator
            </h2>
          </div>
          <div className="lp-preset-row" role="group" aria-label="Volume presets">
            {VOLUME_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="lp-preset-btn"
                data-active={volumeM === preset ? "true" : "false"}
                onClick={() => setVolumeM(preset)}
              >
                {preset >= 1000 ? "1B" : `${preset}M`}
              </button>
            ))}
          </div>
        </div>

        <div className="lp-sliders-col">
          <div>
            <div className="lp-slider-label">
              <label htmlFor={volumeId}>Monthly volume</label>
              <span className="lp-slider-val">
                {volumeM >= 1000 ? `${(volumeM / 1000).toFixed(1)}B tokens` : `${volumeM}M tokens`}
              </span>
            </div>
            <input
              id={volumeId}
              type="range"
              min={50}
              max={2000}
              step={50}
              value={volumeM}
              className="cg-slider"
              onChange={(event) => setVolumeM(Number(event.target.value))}
            />
          </div>

          <div>
            <div className="lp-slider-label">
              <label htmlFor={cacheId}>Sticky cache hit rate</label>
              <span className="lp-slider-val">{cacheHit}% hits</span>
            </div>
            <input
              id={cacheId}
              type="range"
              min={0}
              max={90}
              step={5}
              value={cacheHit}
              className="cg-slider"
              onChange={(event) => setCacheHit(Number(event.target.value))}
            />
          </div>
        </div>

        <div className="silk-aurora-card lp-savings-aurora">
          <SilkCanvas />
          <div className="lp-savings-top">
            <div>
              <p className="lp-savings-kicker">■ Estimated annual savings</p>
              <p className="lp-savings-fig">${Math.round(annualSavings).toLocaleString("en-US")}</p>
            </div>
            <span className="lp-savings-pill">{multiplier.toFixed(1)}× cheaper</span>
          </div>
          <div className="lp-savings-sub">
            <div>
              <p className="lp-savings-sub-lbl">Pool / Mo</p>
              <p className="lp-savings-sub-val">${Math.round(poolMo).toLocaleString("en-US")}/mo</p>
            </div>
            <div>
              <p className="lp-savings-sub-lbl">List / Mo</p>
              <p className="lp-savings-sub-strike">
                ${Math.round(listMo).toLocaleString("en-US")}/mo
              </p>
            </div>
            <div>
              <p className="lp-savings-sub-lbl">Base fee</p>
              <p className="lp-savings-sub-green">$0/mo</p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
