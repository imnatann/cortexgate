"use client";

import { useState } from "react";
import InlineNotice from "@/components/ui/InlineNotice";
import { monthlyPlanUsd, starterGrantUsd, type Model } from "@/lib/data";
import { compactTokens, usd } from "@/lib/format";

const AMOUNTS = [5, 25, 100, 500];
const RAILS = ["USDC (Solana)", "USDC (Base)", "QRIS", "Card"];
const YIELD_MODELS = [
  "anthropic/claude-3.7-sonnet",
  "openai/gpt-5",
  "google/gemini-2.5-pro",
  "deepseek/deepseek-v4",
];

export default function TopUpEstimator({
  modelById,
}: {
  modelById: Record<string, Model>;
}) {
  const [amount, setAmount] = useState(25);
  const [rail, setRail] = useState(RAILS[0]);
  const [confirmed, setConfirmed] = useState(false);

  return (
    <article className="card lp-topup" aria-labelledby="topup-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">Pay-as-you-go credits</span>
          <h3 className="lp-card-title" id="topup-title">
            Top-up estimator
          </h3>
        </div>
        <span className="badge">No subscription</span>
      </div>

      <div className="lp-topup-block">
        <span className="lp-topup-label" id="topup-amount-label">
          Amount
        </span>
        <div className="lp-chips" role="group" aria-labelledby="topup-amount-label">
          {AMOUNTS.map((value) => (
            <button
              key={value}
              type="button"
              className="lp-chip lp-amount"
              aria-pressed={value === amount}
              onClick={() => {
                setAmount(value);
                setConfirmed(false);
              }}
            >
              {usd(value, 0)}
            </button>
          ))}
        </div>
      </div>

      <div className="lp-topup-block">
        <span className="lp-topup-label" id="topup-rail-label">
          Settlement rail
        </span>
        <div className="lp-chips" role="group" aria-labelledby="topup-rail-label">
          {RAILS.map((value) => (
            <button
              key={value}
              type="button"
              className="lp-chip"
              aria-pressed={value === rail}
              onClick={() => {
                setRail(value);
                setConfirmed(false);
              }}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="lp-topup-block">
        <span className="lp-topup-label" id="topup-yield-label">
          Input tokens per top-up at pool rates
        </span>
        <div className="lp-yield-grid" role="group" aria-labelledby="topup-yield-label">
          {YIELD_MODELS.map((id) => {
            const model = modelById[id];
            if (!model) return null;
            const tokens = model.poolIn ? (amount / model.poolIn) * 1_000_000 : 0;
            return (
              <div className="lp-yield" key={id}>
                <span className="lp-yield-name">{model.name}</span>
                <span className="lp-yield-value">{compactTokens(tokens)}</span>
                <span className="lp-yield-rate">
                  {usd(model.poolIn, 2)} per 1M input
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {confirmed ? (
        <div className="lp-topup-confirm">
          <InlineNotice tone="success" title="Top-up preview">
            {usd(amount, 0)} by {rail} would credit the wallet instantly. No payment was sent and
            no balance changed.
          </InlineNotice>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setConfirmed(false)}
          >
            Reset
          </button>
        </div>
      ) : (
        <div className="lp-topup-action">
          <button
            type="button"
            className="btn btn-solid lp-topup-btn"
            onClick={() => setConfirmed(true)}
          >
            Top up {usd(amount, 0)} credits
          </button>
          <span className="lp-topup-hint mono">Balance never expires</span>
        </div>
      )}

      <div className="lp-topup-footer">
        <span>{usd(monthlyPlanUsd, 0)} monthly plan</span>
        <span>Balance never expires</span>
        <span>{usd(starterGrantUsd, 0)} starter credit</span>
        <span>USDC per-token settlement</span>
      </div>
    </article>
  );
}
