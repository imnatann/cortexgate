"use client";

import Link from "next/link";
import ProviderIcon from "@/components/brand/ProviderIcon";
import type { Model } from "@/lib/data";
import { pct, usd } from "@/lib/format";

export default function Orderbook({ models }: { models: Model[] }) {
  const preview = models.slice(0, 5);

  return (
    <article className="cg-card lp-card-pad" aria-labelledby="orderbook-title">
      <div>
        <div className="lp-card-header">
          <div>
            <p className="lp-kicker">04 / Live orderbook</p>
            <h2 className="lp-card-h2" id="orderbook-title">
              Pooled frontier rates
            </h2>
          </div>
          <Link href="/models" className="lp-ob-link">
            Full orderbook →
          </Link>
        </div>

        <div className="lp-ob-list">
          {preview.map((model) => (
            <div className="lp-ob-row" key={model.id}>
              <div className="lp-ob-name">
                <ProviderIcon provider={model.provider} size={16} />
                <span>{model.name}</span>
              </div>
              <div className="lp-ob-rates">
                <span className="lp-ob-list-price">{usd(model.listIn)}</span>
                <strong className="lp-ob-pool-price">{usd(model.poolIn)}</strong>
                <span className="lp-ob-disc">-{pct(model.discount, 0)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lp-ob-foot">
        <span>Explore all 12 Console pages:</span>
        <Link href="/dashboard" className="btn btn-solid">
          Open Console →
        </Link>
      </div>
    </article>
  );
}
