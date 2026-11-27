"use client";

import { useId, useState } from "react";
import InlineNotice from "@/components/ui/InlineNotice";
import StatusChip from "@/components/ui/StatusChip";
import { classNames } from "@/lib/format";
import styles from "@/app/publisher/publisher.module.css";

type Cadence = "Daily Auto-Sweep" | "Weekly" | "Manual";
type PricingMode = "auto" | "floor";

const CADENCES: Array<{ id: Cadence; label: string }> = [
  { id: "Daily Auto-Sweep", label: "Daily" },
  { id: "Weekly", label: "Weekly" },
  { id: "Manual", label: "Manual" },
];

const CADENCE_DETAIL: Record<Cadence, string> = {
  "Daily Auto-Sweep": "Settles every 24 hours at 00:00 UTC.",
  Weekly: "Settles Monday 00:00 UTC.",
  Manual: "You trigger each sweep from the wallet.",
};

const PRICING_MODES: Array<{ id: PricingMode; label: string }> = [
  { id: "auto", label: "Auto-match" },
  { id: "floor", label: "Custom floor" },
];

const SOLANA_PATTERN = /^[A-Za-z0-9]{32,44}$/;
const EVM_PATTERN = /^0x[a-fA-F0-9]{40}$/;

interface PayoutSettingsProps {
  initialWallet: string;
  initialCadence: string;
  initialFloorPct: number;
}

export default function PayoutSettings({
  initialWallet,
  initialCadence,
  initialFloorPct,
}: PayoutSettingsProps) {
  const [wallet, setWallet] = useState(initialWallet);
  const [cadence, setCadence] = useState<Cadence>(
    CADENCES.some((entry) => entry.id === initialCadence)
      ? (initialCadence as Cadence)
      : "Daily Auto-Sweep",
  );
  const [pricing, setPricing] = useState<PricingMode>("auto");
  const [floor, setFloor] = useState(String(initialFloorPct));
  const [saved, setSaved] = useState<{
    wallet: string;
    cadence: Cadence;
    floor: string;
  } | null>(null);
  const walletId = useId();
  const walletErrorId = `${walletId}-error`;
  const floorId = useId();

  const trimmed = wallet.trim();
  const walletValid = SOLANA_PATTERN.test(trimmed) || EVM_PATTERN.test(trimmed);
  const floorValue = Number.parseInt(floor, 10);
  const floorValid =
    pricing === "auto" ||
    (Number.isFinite(floorValue) && floorValue >= 40 && floorValue <= 100);

  const dirty =
    trimmed !== initialWallet ||
    cadence !== initialCadence ||
    pricing !== "auto" ||
    floor !== String(initialFloorPct);
  const savedMatches = saved
    ? saved.wallet === trimmed && saved.cadence === cadence && saved.floor === floor
    : false;

  function handleSave() {
    if (!walletValid || !floorValid) return;
    setSaved({ wallet: trimmed, cadence, floor });
  }

  return (
    <section className={styles.payoutPanel} aria-labelledby="payout-heading">
      <div className={styles.panelHead}>
        <h2 className={styles.cardTitle} id="payout-heading">
          Automated USDC payout settings
        </h2>
        <p className={styles.cardSub}>
          Settlement targets the wallet below. Address changes require a re-verification pass.
        </p>
      </div>

      <div className={styles.payoutBody}>
        <div className="field">
          <label htmlFor={walletId}>Payout wallet</label>
          <div className={styles.walletRow}>
            <input
              id={walletId}
              className={classNames(
                "input",
                styles.walletInput,
                walletValid ? undefined : styles.inputInvalid,
              )}
              type="text"
              inputMode="text"
              spellCheck={false}
              value={wallet}
              placeholder="Paste a Solana or Base wallet"
              aria-invalid={walletValid ? undefined : true}
              aria-describedby={walletValid ? undefined : walletErrorId}
              onChange={(event) => {
                setWallet(event.currentTarget.value);
                setSaved(null);
              }}
            />
            {walletValid ? (
              <StatusChip tone="success" label="Verified" dot />
            ) : (
              <StatusChip tone="warn" label="Unverified" />
            )}
          </div>
          {walletValid ? (
            <span className={styles.fieldHint}>
              Solana or Base format accepted. Signature verification runs on save.
            </span>
          ) : (
            <span className={styles.fieldError} id={walletErrorId}>
              Enter a 32 to 44 character Solana address or a 0x Base address.
            </span>
          )}
        </div>

        <fieldset className={styles.optionFieldset}>
          <legend className={styles.optionLegend}>Settlement cadence</legend>
          <div className={styles.segmented}>
            {CADENCES.map((entry) => (
              <label
                key={entry.id}
                className={styles.segment}
                data-checked={cadence === entry.id ? "true" : "false"}
              >
                <input
                  className={styles.segmentInput}
                  type="radio"
                  name="payout-cadence"
                  value={entry.id}
                  checked={cadence === entry.id}
                  onChange={() => {
                    setCadence(entry.id);
                    setSaved(null);
                  }}
                />
                <span className={styles.segmentLabel}>{entry.label}</span>
              </label>
            ))}
          </div>
          <p className={styles.optionDetail}>{CADENCE_DETAIL[cadence]}</p>
        </fieldset>

        <fieldset className={styles.optionFieldset}>
          <legend className={styles.optionLegend}>Pricing mode</legend>
          <div className={styles.segmented}>
            {PRICING_MODES.map((entry) => (
              <label
                key={entry.id}
                className={styles.segment}
                data-checked={pricing === entry.id ? "true" : "false"}
              >
                <input
                  className={styles.segmentInput}
                  type="radio"
                  name="payout-pricing"
                  value={entry.id}
                  checked={pricing === entry.id}
                  onChange={() => {
                    setPricing(entry.id);
                    setSaved(null);
                  }}
                />
                <span className={styles.segmentLabel}>{entry.label}</span>
              </label>
            ))}
          </div>
          <p className={styles.optionDetail}>
            {pricing === "auto"
              ? "Tracks the pool median, currently 75% of list price."
              : "Hold a minimum rate per 1M tokens. Nodes above the floor stay queued until the market clears at your rate."}
          </p>
        </fieldset>

        {pricing === "floor" ? (
          <div className="field">
            <label htmlFor={floorId}>Floor rate</label>
            <div className={styles.floorRow}>
              <input
                id={floorId}
                className={classNames(
                  "input",
                  styles.floorInput,
                  floorValid ? undefined : styles.inputInvalid,
                )}
                type="number"
                inputMode="numeric"
                min={40}
                max={100}
                step={1}
                value={floor}
                aria-invalid={floorValid ? undefined : true}
                onChange={(event) => {
                  setFloor(event.currentTarget.value);
                  setSaved(null);
                }}
              />
              <span className={styles.floorUnit}>% of list</span>
            </div>
            <span className={floorValid ? styles.fieldHint : styles.fieldError}>
              {floorValid ? "Allowed range 40 to 100 percent of list price." : "Enter 40 to 100."}
            </span>
          </div>
        ) : null}
      </div>

      {saved ? (
        <div className={styles.payoutNotice}>
          <InlineNotice tone="success" title="Payout settings saved">
            {saved.cadence} settlement is now configured for the verified wallet. No transaction
            is broadcast in this concept build.
          </InlineNotice>
        </div>
      ) : null}

      <div className={styles.payoutFoot}>
        <button
          type="button"
          className="btn btn-solid"
          onClick={handleSave}
          disabled={!walletValid || !floorValid || savedMatches || (!dirty && !saved)}
        >
          {saved ? "Saved" : "Save payout settings"}
        </button>
        <p className={styles.saveHint} aria-live="polite">
          {saved
            ? `Settlement set to ${saved.cadence.toLowerCase()} for ${saved.wallet.slice(0, 6)}...${saved.wallet.slice(-4)}.`
            : dirty
              ? "Unsaved changes."
              : "No pending changes."}
        </p>
      </div>
    </section>
  );
}
