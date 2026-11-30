"use client";

import { useEffect, useId, useState } from "react";
import CopyButton from "@/components/ui/CopyButton";
import { useEnvironment } from "@/components/ui/EnvironmentContext";
import InlineNotice from "@/components/ui/InlineNotice";
import StatusChip from "@/components/ui/StatusChip";
import type { Model } from "@/lib/data";
import { classNames, compactTokens, shortHash, usd } from "@/lib/format";
import styles from "@/app/wallet/wallet.module.css";

interface TopUpTerminalProps {
  models: Model[];
  action: (formData: FormData) => void;
  pending: boolean;
  credited: boolean;
  errorMessage?: string | null;
}

type Phase = "idle" | "pending" | "credited";
type RailCategory = "usdc" | "crypto" | "qris";

interface SubOption {
  id: string;
  label: string;
  hint: string;
  network: string;
  ledgerLabel: string;
  address: string;
  unit: string;
  rateUsd: number;
}

interface RailGroup {
  id: RailCategory;
  name: string;
  badge: string;
  summary: string;
  subLabel: string;
  options: SubOption[];
}

const PRESET_AMOUNTS = [5, 25, 100, 500];
const MIN_AMOUNT = 5;
const IDR_PER_USD = 16200;

const RAIL_GROUPS: RailGroup[] = [
  {
    id: "usdc",
    name: "USDC",
    badge: "0% fee · ~0.4s",
    summary: "Solana · Base · Arbitrum",
    subLabel: "Settlement network",
    options: [
      {
        id: "usdc-sol",
        label: "Solana",
        hint: "~0.4s",
        network: "Solana SPL USDC",
        ledgerLabel: "USDC SOL",
        address: "CG7x9mQ2rT4vL8sK1pN6yH3dF5gJ0wZ2aU9eI4bPq",
        unit: "USDC",
        rateUsd: 1,
      },
      {
        id: "usdc-base",
        label: "Base",
        hint: "~2s",
        network: "Base ERC-20 USDC",
        ledgerLabel: "USDC BASE",
        address: "0x7c4e9a1d2b8f5c3e6a0d4b7f1c9e2a5d8b3f6c0e",
        unit: "USDC",
        rateUsd: 1,
      },
      {
        id: "usdc-arb",
        label: "Arbitrum",
        hint: "~0.5s",
        network: "Arbitrum One USDC",
        ledgerLabel: "USDC ARB",
        address: "0x9a2f7c14e8b3d051a72e6b9c408f13d2e5a9b14c",
        unit: "USDC",
        rateUsd: 1,
      },
    ],
  },
  {
    id: "crypto",
    name: "Cryptocurrency",
    badge: "Auto-swap USD",
    summary: "ETH · SOL · BTC · USDT",
    subLabel: "Select coin",
    options: [
      {
        id: "crypto-eth",
        label: "ETH",
        hint: "~15s",
        network: "Ethereum Mainnet",
        ledgerLabel: "CRYPTO ETH",
        address: "0x4e8a9c3b1f7d2e6059a4b8c3f1d7e2a0948c6b12",
        unit: "ETH",
        rateUsd: 3420,
      },
      {
        id: "crypto-sol",
        label: "SOL",
        hint: "~0.4s",
        network: "Solana Native",
        ledgerLabel: "CRYPTO SOL",
        address: "So11x8mQ2rT4vL8sK1pN6yH3dF5gJ0wZ2aU9eI4bCr",
        unit: "SOL",
        rateUsd: 192,
      },
      {
        id: "crypto-btc",
        label: "BTC",
        hint: "~10m",
        network: "Bitcoin SegWit",
        ledgerLabel: "CRYPTO BTC",
        address: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
        unit: "BTC",
        rateUsd: 96400,
      },
      {
        id: "crypto-usdt",
        label: "USDT",
        hint: "~3s",
        network: "TRC-20 USDT",
        ledgerLabel: "CRYPTO USDT",
        address: "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE",
        unit: "USDT",
        rateUsd: 1,
      },
    ],
  },
  {
    id: "qris",
    name: "QRIS",
    badge: "Instant IDR",
    summary: "GoPay · OVO · BCA · Mandiri",
    subLabel: "Indonesian bank & e-wallet scan",
    options: [
      {
        id: "qris-idn",
        label: "QRIS Instant",
        hint: "Instant",
        network: "QRIS National IDN",
        ledgerLabel: "QRIS",
        address: "",
        unit: "IDR",
        rateUsd: 1,
      },
    ],
  },
];

const PHASE_TEXT: Record<Exclude<Phase, "idle">, string> = {
  pending: "Waiting for the network to accept the transfer.",
  credited: "Credits are available and one ledger row was added below.",
};

function RailGlyph({ kind }: { kind: RailCategory }) {
  if (kind === "usdc") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6.5v11M14.7 9.2c0-1-1.2-1.7-2.7-1.7s-2.7.7-2.7 1.7 1 1.5 2.7 1.8 2.7.8 2.7 1.9-1.2 1.8-2.7 1.8-2.7-.8-2.7-1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "crypto") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M12 2.5 18.8 12 12 21.5 5.2 12 12 2.5Z" strokeLinejoin="round" />
        <path d="m5.6 12 6.4 3.4 6.4-3.4" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
      <path d="M13.5 13.5h3v3h-3zM18.5 13.5h2v2M14 20.5h6.5v-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function formatAssetAmount(usdAmount: number, option: SubOption): string {
  if (option.unit === "USDC" || option.unit === "USDT") {
    return `${usd(usdAmount)} ${option.unit}`;
  }
  const units = usdAmount / option.rateUsd;
  const digits = option.unit === "BTC" ? 6 : 4;
  return `${units.toFixed(digits)} ${option.unit}`;
}

function formatIdr(usdAmount: number): string {
  const idr = Math.round(usdAmount * IDR_PER_USD);
  return `Rp ${String(idr).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

function nextKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `dep_${Date.now()}`;
}

export default function TopUpTerminal({
  models,
  action,
  pending,
  credited,
  errorMessage,
}: TopUpTerminalProps) {
  const envSummary = useEnvironment();
  const maxAmount = envSummary.maxDepositUsd;
  const visiblePresets = PRESET_AMOUNTS.filter((value) => value <= maxAmount);
  const [preset, setPreset] = useState(25);
  const [custom, setCustom] = useState("");
  const [railCategory, setRailCategory] = useState<RailCategory>("usdc");
  const [selectedSubByGroup, setSelectedSubByGroup] = useState<Record<RailCategory, string>>({
    usdc: "usdc-sol",
    crypto: "crypto-eth",
    qris: "qris-idn",
  });
  const [dismissed, setDismissed] = useState(false);
  const [submissionKey, setSubmissionKey] = useState("");
  const groupId = useId();
  const customId = useId();
  const customErrorId = `${customId}-error`;

  useEffect(() => {
    setSubmissionKey(nextKey());
  }, []);

  const group = RAIL_GROUPS.find((entry) => entry.id === railCategory) ?? RAIL_GROUPS[0]!;
  const activeOption =
    group.options.find((opt) => opt.id === selectedSubByGroup[group.id]) ?? group.options[0]!;

  const parsedCustom = custom.trim() === "" ? null : Number(custom);
  const customInvalid =
    parsedCustom !== null &&
    (!Number.isFinite(parsedCustom) || parsedCustom < MIN_AMOUNT || parsedCustom > maxAmount);
  const amount = customInvalid ? 0 : parsedCustom ?? preset;
  const amountValid =
    Number.isFinite(amount) && amount >= MIN_AMOUNT && amount <= maxAmount;
  const phase: Phase = pending ? "pending" : credited && !dismissed ? "credited" : "idle";
  const locked = phase !== "idle";
  const canConfirm = amountValid && phase === "idle";

  const byInput = [...models].sort((a, b) => a.poolIn - b.poolIn);
  const cheapest = byInput[0];
  const priciest = byInput[byInput.length - 1];
  const claudeTokens = amountValid && priciest ? (amount / priciest.poolIn) * 1_000_000 : 0;
  const deepseekTokens = amountValid && cheapest ? (amount / cheapest.poolIn) * 1_000_000 : 0;

  const qrisReference = `CG-QRIS-${Math.round(amount * 100)}`;
  const stepIndex = phase === "pending" ? 1 : phase === "credited" ? 2 : -1;

  function choosePreset(value: number) {
    if (locked) return;
    setPreset(value);
    setCustom("");
  }

  function startAnother() {
    setDismissed(true);
    setCustom("");
    setPreset(25);
    setSubmissionKey(nextKey());
  }

  return (
    <section className={classNames("card", styles.terminalCard)} aria-labelledby="topup-heading">
      <div className={styles.terminalHead}>
        <div>
          <h2 className={styles.cardTitle} id="topup-heading">
            Add credits instantly
          </h2>
          <p className={styles.simNote}>Funds settle to your credit balance.</p>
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
          {visiblePresets.map((value) => {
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
                max={maxAmount}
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
                Enter an amount between $5 and ${maxAmount.toLocaleString("en-US")}.
              </span>
            ) : (
              <span className={styles.fieldHint}>
                Minimum $5, maximum ${maxAmount.toLocaleString("en-US")}. Leave blank to use a preset.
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
            {RAIL_GROUPS.map((entry) => {
              const checked = entry.id === railCategory;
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
                    onChange={() => setRailCategory(entry.id)}
                  />
                  <div className={styles.railTopRow}>
                    <span className={styles.railIconBox} aria-hidden="true">
                      <RailGlyph kind={entry.id} />
                    </span>
                    <span className={styles.railMark} aria-hidden="true">
                      {checked ? (
                        <svg
                          width="11"
                          height="11"
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        >
                          <path
                            d="M3 8.5 6.2 11.7 13 4.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : null}
                    </span>
                  </div>
                  <div className={styles.railBody}>
                    <span className={styles.railName}>{entry.name}</span>
                    <span className={styles.railSummary}>{entry.summary}</span>
                  </div>
                  <span className={styles.railBadge}>{entry.badge}</span>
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
          {group.options.length > 1 ? (
            <div className={styles.subOptionBar}>
              <span className={styles.subOptionLabel}>{group.subLabel}</span>
              <div className={styles.subOptionList} role="group" aria-label={group.subLabel}>
                {group.options.map((opt) => {
                  const active = opt.id === activeOption.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={styles.subOptionBtn}
                      aria-pressed={active}
                      disabled={locked}
                      onClick={() =>
                        setSelectedSubByGroup((prev) => ({
                          ...prev,
                          [group.id]: opt.id,
                        }))
                      }
                    >
                      <span>{opt.label}</span>
                      <span className={styles.subOptionHint}>{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className={styles.previewGrid}>
            {railCategory === "qris" ? (
              <div className={styles.depositBox}>
                <div className={styles.qrWrap}>
                  <span className={styles.qr} role="img" aria-hidden="true" />
                </div>
                <div className={styles.depositMeta}>
                  <p className={styles.overline}>Scan QRIS · Indonesia</p>
                  <div className={styles.addressRow}>
                    <code className={styles.address}>{qrisReference}</code>
                    <CopyButton value={qrisReference} label="Copy ref" variant="ghost" />
                  </div>
                  <div className={styles.badgeRow}>
                    <StatusChip tone="info" label="QRIS National IDN" />
                    <span className={styles.amountMono}>
                      {amountValid ? `${usd(amount)} · ~${formatIdr(amount)} est.` : "Amount pending"}
                    </span>
                  </div>
                  <p className={styles.fieldHint}>
                    Supports BCA, Mandiri, GoPay, OVO, DANA &amp; ShopeePay. Credits USD automatically.
                  </p>
                </div>
              </div>
            ) : (
              <div className={styles.depositBox}>
                <div className={styles.qrWrap}>
                  <span className={styles.qr} role="img" aria-hidden="true" />
                </div>
                <div className={styles.depositMeta}>
                  <p className={styles.overline}>Deposit address</p>
                  <div className={styles.addressRow}>
                    <code className={styles.address} title={activeOption.address}>
                      {shortHash(activeOption.address, 6, 6)}
                    </code>
                    <CopyButton value={activeOption.address} label="Copy address" variant="ghost" />
                  </div>
                  <div className={styles.badgeRow}>
                    <StatusChip tone="neutral" label={activeOption.network} />
                    <span className={styles.amountMono}>
                      {amountValid ? formatAssetAmount(amount, activeOption) : "Amount pending"}
                    </span>
                  </div>
                </div>
              </div>
            )}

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
        </div>
      </div>

      <div className={styles.confirmBlock}>
        <form action={action}>
          <input type="hidden" name="amount" value={amount} />
          <input type="hidden" name="rail" value={activeOption.ledgerLabel} />
          <input type="hidden" name="idempotencyKey" value={submissionKey} />
          <button
            type="submit"
            className={classNames("btn", "btn-solid", styles.confirmBtn)}
            onClick={() => setDismissed(false)}
            disabled={!canConfirm}
          >
            {phase === "idle"
              ? `Confirm ${amountValid ? usd(amount) : "amount"} via ${activeOption.label}`
              : phase === "credited"
                ? "Deposit credited"
                : "Settlement running"}
          </button>
        </form>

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

        {phase === "idle" && errorMessage && !dismissed ? (
          <InlineNotice tone="warn" title="Deposit rejected">
            {errorMessage}
          </InlineNotice>
        ) : null}

        {phase === "pending" ? (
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
