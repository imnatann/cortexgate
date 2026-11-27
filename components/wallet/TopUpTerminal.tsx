"use client";

import { useEffect, useId, useRef, useState } from "react";
import CopyButton from "@/components/ui/CopyButton";
import InlineNotice from "@/components/ui/InlineNotice";
import StatusChip from "@/components/ui/StatusChip";
import type { Model } from "@/lib/data";
import { classNames, compactTokens, shortHash, usd } from "@/lib/format";
import styles from "@/app/wallet/wallet.module.css";

export interface DepositInput {
  amount: number;
  railLabel: string;
}

interface TopUpTerminalProps {
  models: Model[];
  onDeposit: (deposit: DepositInput) => void;
}

type Phase = "idle" | "pending" | "confirming" | "credited";

interface Rail {
  id: string;
  name: string;
  finality: string;
  network: string;
  ledgerLabel: string;
  kind: "usdc" | "fiat";
  address?: string;
}

const PRESET_AMOUNTS = [5, 25, 100, 500];
const MIN_AMOUNT = 5;
const MAX_AMOUNT = 10000;

const RAILS: Rail[] = [
  {
    id: "usdc-sol",
    name: "USDC (Solana)",
    finality: "~0.4s finality",
    network: "Solana SPL USDC",
    ledgerLabel: "USDC SOL",
    kind: "usdc",
    address: "CG7x9mQ2rT4vL8sK1pN6yH3dF5gJ0wZ2aU9eI4bPq",
  },
  {
    id: "usdc-base",
    name: "USDC (Base)",
    finality: "~2s finality",
    network: "Base ERC-20 USDC",
    ledgerLabel: "USDC BASE",
    kind: "usdc",
    address: "0x7c4e9a1d2b8f5c3e6a0d4b7f1c9e2a5d8b3f6c0e",
  },
  {
    id: "qris",
    name: "QRIS",
    finality: "Instant IDN",
    network: "QRIS",
    ledgerLabel: "QRIS",
    kind: "fiat",
  },
  {
    id: "card",
    name: "Card / Apple Pay",
    finality: "Stripe",
    network: "Card",
    ledgerLabel: "CARD",
    kind: "fiat",
  },
];

const PHASE_TEXT: Record<Exclude<Phase, "idle">, string> = {
  pending: "Waiting for the network to accept the transfer.",
  confirming: "Checking finality on the selected rail.",
  credited: "Credits are available and one ledger row was added below.",
};

export default function TopUpTerminal({ models, onDeposit }: TopUpTerminalProps) {
  const [preset, setPreset] = useState(25);
  const [custom, setCustom] = useState("");
  const [railId, setRailId] = useState(RAILS[0].id);
  const [phase, setPhase] = useState<Phase>("idle");
  const timers = useRef<number[]>([]);
  const groupId = useId();
  const customId = useId();
  const customErrorId = `${customId}-error`;

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  const rail = RAILS.find((entry) => entry.id === railId) ?? RAILS[0];
  const parsedCustom = custom.trim() === "" ? null : Number(custom);
  const customInvalid =
    parsedCustom !== null &&
    (!Number.isFinite(parsedCustom) || parsedCustom < MIN_AMOUNT || parsedCustom > MAX_AMOUNT);
  const amount = customInvalid ? 0 : parsedCustom ?? preset;
  const amountValid =
    Number.isFinite(amount) && amount >= MIN_AMOUNT && amount <= MAX_AMOUNT;
  const locked = phase !== "idle";
  const canConfirm = amountValid && phase === "idle";

  // Cheapest and priciest input rates in the catalog, so the yield range tracks the real rows.
  const byInput = [...models].sort((a, b) => a.poolIn - b.poolIn);
  const cheapest = byInput[0];
  const priciest = byInput[byInput.length - 1];
  const claudeTokens = amountValid && priciest ? (amount / priciest.poolIn) * 1_000_000 : 0;
  const deepseekTokens = amountValid && cheapest ? (amount / cheapest.poolIn) * 1_000_000 : 0;

  const reference = `SIM-${rail.id.toUpperCase()}-${Math.round(amount * 100)}`;

  const stepIndex =
    phase === "pending" ? 0 : phase === "confirming" ? 1 : phase === "credited" ? 2 : -1;

  function choosePreset(value: number) {
    if (locked) return;
    setPreset(value);
    setCustom("");
  }

  function confirmDeposit() {
    if (!canConfirm) return;
    setPhase("pending");
    timers.current.push(
      window.setTimeout(() => {
        setPhase("confirming");
      }, 900),
    );
    timers.current.push(
      window.setTimeout(() => {
        setPhase("credited");
        onDeposit({ amount, railLabel: rail.ledgerLabel });
      }, 1900),
    );
  }

  function startAnother() {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    setPhase("idle");
    setCustom("");
    setPreset(25);
  }

  return (
    <section className={classNames("card", styles.terminalCard)} aria-labelledby="topup-heading">
      <div className={styles.terminalHead}>
        <div>
          <h2 className={styles.cardTitle} id="topup-heading">
            Add credits instantly
          </h2>
          <p className={styles.simNote}>Funds settle to the demo balance.</p>
        </div>
        <StatusChip tone="neutral" label="0% deposit fee" />
      </div>

      <div className={styles.step}>
        <p className={styles.overline}>
          <span className={styles.stepNum} aria-hidden="true">
            01
          </span>
          Select amount
        </p>
        <div className={styles.amountRow} role="group" aria-label="Preset amounts">
          {PRESET_AMOUNTS.map((value) => {
            const active = custom.trim() === "" && preset === value;
            return (
              <button
                key={value}
                type="button"
                className={styles.amountOption}
                aria-pressed={active}
                disabled={locked}
                onClick={() => choosePreset(value)}
              >
                {usd(value, 0)}
              </button>
            );
          })}
        </div>
        <div className={styles.fieldRow}>
          <div className="field">
            <label htmlFor={customId}>Custom amount</label>
            <span className={styles.inputWrap}>
              <span className={styles.inputPrefix} aria-hidden="true">
                $
              </span>
              <input
                id={customId}
                className={classNames(
                  "input",
                  styles.prefixedInput,
                  customInvalid ? styles.inputInvalid : undefined,
                )}
                type="number"
                inputMode="decimal"
                min={MIN_AMOUNT}
                max={MAX_AMOUNT}
                step="1"
                placeholder="25"
                value={custom}
                disabled={locked}
                aria-invalid={customInvalid || undefined}
                aria-describedby={customInvalid ? customErrorId : undefined}
                onChange={(event) => setCustom(event.currentTarget.value)}
              />
            </span>
            {customInvalid ? (
              <span className={styles.errorText} id={customErrorId}>
                Enter an amount between $5 and $10,000.
              </span>
            ) : (
              <span className={styles.fieldHint}>
                Minimum $5, maximum $10,000. Leave blank to use a preset.
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={styles.step}>
        <p className={styles.overline}>
          <span className={styles.stepNum} aria-hidden="true">
            02
          </span>
          Payment rail
        </p>
        <fieldset className={styles.railFieldset}>
          <legend className="cg-visually-hidden">Payment rail</legend>
          <div className={styles.railGrid}>
            {RAILS.map((entry) => {
              const checked = entry.id === railId;
              return (
                <label
                  key={entry.id}
                  className={styles.rail}
                  data-checked={checked ? "true" : "false"}
                >
                  <input
                    className={styles.railInput}
                    type="radio"
                    name={groupId}
                    value={entry.id}
                    checked={checked}
                    disabled={locked}
                    onChange={() => setRailId(entry.id)}
                  />
                  <span className={styles.railBody}>
                    <span className={styles.railName}>{entry.name}</span>
                    <span className={styles.railFinality}>{entry.finality}</span>
                  </span>
                  <span className={styles.railMark} aria-hidden="true">
                    {checked ? (
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          d="M3 8.5 6.2 11.7 13 4.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className={styles.step}>
        <p className={styles.overline}>
          <span className={styles.stepNum} aria-hidden="true">
            03
          </span>
          Settlement preview
        </p>
        <div className={styles.preview}>
          {rail.kind === "usdc" && rail.address ? (
            <div className={styles.previewGrid}>
              <div className={styles.depositBox}>
                <div className={styles.qrWrap}>
                  <span
                    className={styles.qr}
                    role="img"
                    aria-hidden="true"
                  />
                </div>
                <div className={styles.depositMeta}>
                  <p className={styles.overline}>Deposit address</p>
                  <div className={styles.addressRow}>
                    <code className={styles.address} title={rail.address}>
                      {shortHash(rail.address, 6, 6)}
                    </code>
                    <CopyButton value={rail.address} label="Copy address" variant="ghost" />
                  </div>
                  <div className={styles.badgeRow}>
                    <StatusChip tone="neutral" label={rail.network} />
                    <span className={styles.amountMono}>
                      {amountValid ? `${usd(amount)} USDC` : "Amount pending"}
                    </span>
                  </div>
                </div>
              </div>
              <div className={styles.yieldBox}>
                <p className={styles.overline}>Token yield at pool rates</p>
                {amountValid ? (
                  <>
                    <p className={styles.yieldLine}>
                      <strong>{compactTokens(claudeTokens)}</strong> {priciest?.name ?? "the priciest model"} input tokens
                    </p>
                    <p className={styles.yieldLine}>
                      <strong>{compactTokens(deepseekTokens)}</strong> {cheapest?.name ?? "the cheapest model"} input tokens
                    </p>
                    <p className={styles.fieldHint}>
                      Computed from {usd(amount)} and current pool input rates. Output tokens
                      settle at higher rates.
                    </p>
                  </>
                ) : (
                  <p className={styles.fieldHint}>Enter a valid amount to see the yield.</p>
                )}
              </div>
            </div>
          ) : (
            <div className={styles.previewGrid}>
              <div className={styles.fiatBox}>
                <p className={styles.overline}>{rail.name} checkout</p>
                <p className={styles.fiatRef}>
                  Reference <span className="mono">{reference}</span>
                </p>
                <p className={styles.fieldHint}>
                  A {rail.name} invoice would open in the processor. The deposit code is shown
                  only for USDC rails.
                </p>
              </div>
              <div className={styles.yieldBox}>
                <p className={styles.overline}>Token yield at pool rates</p>
                {amountValid ? (
                  <>
                    <p className={styles.yieldLine}>
                      <strong>{compactTokens(claudeTokens)}</strong> {priciest?.name ?? "the priciest model"} input tokens
                    </p>
                    <p className={styles.yieldLine}>
                      <strong>{compactTokens(deepseekTokens)}</strong> {cheapest?.name ?? "the cheapest model"} input tokens
                    </p>
                    <p className={styles.fieldHint}>
                      Computed from {usd(amount)} and current pool input rates. Output tokens
                      settle at higher rates.
                    </p>
                  </>
                ) : (
                  <p className={styles.fieldHint}>Enter a valid amount to see the yield.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={styles.confirmBlock}>
        <button
          type="button"
          className={classNames("btn", "btn-solid", styles.confirmBtn)}
          onClick={confirmDeposit}
          disabled={!canConfirm}
        >
          {phase === "idle"
            ? `Confirm ${amountValid ? usd(amount) : "amount"} deposit`
            : phase === "credited"
              ? "Deposit credited"
              : "Settlement running"}
        </button>

        {phase !== "idle" ? (
          <div className={styles.progressBlock}>
            <div className={styles.progressTrack} aria-hidden="true">
              <span
                className={styles.progressFill}
                style={{ transform: `scaleX(${((stepIndex + 1) / 3).toFixed(3)})` }}
              />
            </div>
            <ol className={styles.steps}>
              {["Pending on network", "Confirming finality", "Credited to balance"].map(
                (label, index) => (
                  <li
                    key={label}
                    className={styles.stepItem}
                    data-state={
                      index < stepIndex ? "done" : index === stepIndex ? "active" : "todo"
                    }
                  >
                    <span className={styles.stepDot} aria-hidden="true" />
                    {label}
                  </li>
                ),
              )}
            </ol>
          </div>
        ) : null}

        {phase !== "idle" ? (
          <InlineNotice
            tone={phase === "credited" ? "success" : "info"}
            title={phase === "credited" ? "Deposit credited" : "Settlement in progress"}
          >
            {PHASE_TEXT[phase]}
          </InlineNotice>
        ) : null}

        {phase === "pending" || phase === "confirming" ? (
          <p className="cg-visually-hidden" role="status" aria-live="polite">
            {PHASE_TEXT[phase]}
          </p>
        ) : null}

        {phase === "credited" ? (
          <button type="button" className="btn btn-outline" onClick={startAnother}>
            Start another deposit
          </button>
        ) : null}
      </div>
    </section>
  );
}
