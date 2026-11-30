"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import ConsoleShell, { type ConsoleShellUser } from "@/components/console/ConsoleShell";
import type { EdgeBadge } from "@/lib/db/queries";
import InlineNotice from "@/components/ui/InlineNotice";
import { useEnvironment } from "@/components/ui/EnvironmentContext";
import StatusChip from "@/components/ui/StatusChip";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import CopyButton from "@/components/ui/CopyButton";
import Pagination, { paginateItems } from "@/components/ui/Pagination";
import TopUpTerminal from "@/components/wallet/TopUpTerminal";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import { recordDeposit, type DepositActionResult } from "@/app/wallet/actions";
import {
  savedLifetimePct,
  savedLifetimeUsd,
  spend30dUsd,
  starterGrantUsd,
  type LedgerRow,
  type Model,
} from "@/lib/data";
import { classNames, compactTokens, pct, shortHash, usd } from "@/lib/format";
import styles from "@/app/wallet/wallet.module.css";

type LedgerFilter = "all" | "deposits" | "settlements" | "grants";

const FILTERS: Array<{ id: LedgerFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "deposits", label: "Deposits" },
  { id: "settlements", label: "Settlements" },
  { id: "grants", label: "Grants" },
];

const TYPE_TONE: Record<LedgerRow["type"], "success" | "info" | "neutral"> = {
  DEPOSIT: "info",
  "USAGE SETTLEMENT": "neutral",
  "STARTER CREDIT": "success",
};

function matchesFilter(row: LedgerRow, filter: LedgerFilter): boolean {
  if (filter === "all") return true;
  if (filter === "deposits") return row.type === "DEPOSIT";
  if (filter === "settlements") return row.type === "USAGE SETTLEMENT";
  return row.type === "STARTER CREDIT";
}

function parseAmount(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export default function WalletView({
  ledger,
  models,
  edgeBadge,
  balance: initialBalance,
  user,
  openTicketsCount,
}: {
  ledger: LedgerRow[];
  models: Model[];
  edgeBadge: EdgeBadge;
  balance?: number;
  user?: ConsoleShellUser | null;
  openTicketsCount?: number;
}) {
  const envSummary = useEnvironment();
  const [depositState, depositAction, depositPending] = useActionState(
    async (_previous: DepositActionResult | null, formData: FormData) => recordDeposit(formData),
    null,
  );
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [receipt, setReceipt] = useState<{ reference: string; amount: number } | null>(null);
  const [autoReload, setAutoReload] = useState(true);
  const [threshold, setThreshold] = useState("10.00");
  const [reloadAmount, setReloadAmount] = useState("50.00");

  const balance = initialBalance ?? (ledger[0]?.balanceAfter ?? 0);
  const thresholdValue = parseAmount(threshold);
  const reloadValue = parseAmount(reloadAmount);

  let thresholdError: string | null = null;
  if (!Number.isFinite(thresholdValue) || thresholdValue < 1 || thresholdValue > 5000) {
    thresholdError = "Enter a threshold between $1 and $5,000.";
  }

  let reloadError: string | null = null;
  if (!Number.isFinite(reloadValue) || reloadValue < 1 || reloadValue > 5000) {
    reloadError = "Enter an amount between $1 and $5,000.";
  } else if (!thresholdError && reloadValue < thresholdValue) {
    reloadError = "The reload amount must be at least the threshold.";
  }

  const visibleRows = ledger.filter((row) => matchesFilter(row, filter));
  const pagedRows = paginateItems(visibleRows, page, pageSize);

  return (
    <ConsoleShell
      active="/wallet"
      title="Credits Wallet"
      eyebrow="Pure pay-as-you-go · $0 monthly subscription"
      balance={balance}
      edgeBadge={edgeBadge}
      user={user}
      openTicketsCount={openTicketsCount}
      actions={
        user?.role === "admin" ? (
          <Link className="btn btn-outline" href="/publisher">
            Publisher payouts
          </Link>
        ) : (
          <Link className="btn btn-outline" href="/tickets">
            Billing support
          </Link>
        )
      }
    >
      <p className={styles.lede}>
        Top up once, use anytime. Credits never expire and are deducted down to the exact
        upstream token.
      </p>

      {envSummary.isStaging ? (
        <InlineNotice tone="warn" title="Staging sandbox billing guardrails">
          Staging deposits are capped at ${envSummary.maxDepositUsd.toLocaleString("en-US")} per
          transaction, recorded as sandbox stg_dep_ ledger entries, and isolated from production
          balances.
        </InlineNotice>
      ) : null}

      <div className={styles.heroGrid}>
        <section
          className={classNames("silk-aurora-card", styles.balanceCard)}
          aria-labelledby="balance-heading"
        >
          <SilkCanvas />
          <h2 className={styles.cardTitle} id="balance-heading">
            Credit balance and auto-reload
          </h2>

          <div className={styles.balanceHead}>
            <p className={styles.overline}>Available balance</p>
            <p className={styles.balanceValue}>
              {usd(balance)}
              <span className={styles.balanceUnit}>USDC</span>
            </p>
            <p className={styles.balanceNote}>
              Denominated in USDC. No expiry and no monthly fee.
            </p>
          </div>

          <div className={styles.subMetrics}>
            <div className={styles.metricBlock}>
              <span className={styles.overline}>30-day spend</span>
              <span className={styles.metricValue}>{usd(spend30dUsd)}</span>
              <span className={styles.metricNote}>Billed per token, no minimum</span>
            </div>
            <div className={styles.metricBlock}>
              <span className={styles.overline}>Lifetime saved vs list</span>
              <span className={styles.metricValue}>{usd(savedLifetimeUsd)}</span>
              <span className={styles.metricNote}>
                {pct(savedLifetimePct, 0)} below official API prices
              </span>
            </div>
          </div>

          <div className={styles.autoPanel}>
            <p className={styles.overline}>Auto-reload</p>
            <Toggle
              checked={autoReload}
              onChange={setAutoReload}
              label="Auto-reload balance"
              description="Add credits when the balance falls below your threshold."
            />

            <div className={styles.autoGrid}>
              <div className="field">
                <label htmlFor="auto-threshold">When balance drops below</label>
                <span className={styles.moneyInput}>
                  <span aria-hidden="true">$</span>
                  <input
                    id="auto-threshold"
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={5000}
                    step={1}
                    value={threshold}
                    disabled={!autoReload}
                    aria-invalid={thresholdError ? true : undefined}
                    aria-describedby={thresholdError ? "auto-threshold-error" : undefined}
                    onChange={(event) => setThreshold(event.currentTarget.value)}
                  />
                </span>
                {thresholdError ? (
                  <span className={styles.fieldError} id="auto-threshold-error">
                    {thresholdError}
                  </span>
                ) : (
                  <span className={styles.fieldHint}>Between $1 and $5,000.</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="auto-amount">Automatically add</label>
                <span className={styles.moneyInput}>
                  <span aria-hidden="true">$</span>
                  <input
                    id="auto-amount"
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={5000}
                    step={1}
                    value={reloadAmount}
                    disabled={!autoReload}
                    aria-invalid={reloadError ? true : undefined}
                    aria-describedby={reloadError ? "auto-amount-error" : undefined}
                    onChange={(event) => setReloadAmount(event.currentTarget.value)}
                  />
                </span>
                {reloadError ? (
                  <span className={styles.fieldError} id="auto-amount-error">
                    {reloadError}
                  </span>
                ) : (
                  <span className={styles.fieldHint}>Charged to the saved card or USDC vault.</span>
                )}
              </div>
            </div>

            <p className={styles.autoSummary} aria-live="polite">
              {autoReload
                ? thresholdError || reloadError
                  ? "Auto-reload stays on hold until both values are valid."
                  : `When the balance drops below ${usd(thresholdValue)}, ${usd(
                      reloadValue,
                    )} is added from the saved payment method.`
                : "Auto-reload is off. Every top-up is manual."}
            </p>
          </div>

          <p className={styles.grantLine}>
            <StatusChip tone="info" label="Starter grant" />
            <span>
              {usd(starterGrantUsd)} credited at signup. Balance never expires and carries no
              monthly fee.
            </span>
          </p>
        </section>

        <TopUpTerminal
          models={models}
          action={depositAction}
          pending={depositPending}
          credited={depositState?.ok === true}
          errorMessage={depositState && !depositState.ok ? depositState.error : null}
        />
      </div>

      <section className={styles.ledgerCard} aria-labelledby="ledger-heading">
        <div className={styles.ledgerHead}>
          <div>
            <h2 className={styles.cardTitle} id="ledger-heading">
              Transaction and settlement ledger
            </h2>
            <p className={styles.ledgerSub}>
              Every deposit, grant and daily token settlement, newest first.
            </p>
          </div>
          <Tabs
            items={FILTERS.map((entry) => ({
              id: entry.id,
              label: `${entry.label} ${ledger.filter((row) => matchesFilter(row, entry.id)).length}`,
            }))}
            value={filter}
            onChange={(id) => {
              setFilter(id as LedgerFilter);
              setPage(1);
            }}
            ariaLabel="Filter ledger rows"
            size="sm"
          />
        </div>

        <div
          role="tabpanel"
          id={`panel-${filter}`}
          aria-labelledby={`tab-${filter}`}
        >
          <p className="cg-visually-hidden" role="status">
            {receipt
              ? `Receipt ready for ${receipt.reference}.`
              : ""}
          </p>

          {receipt ? (
            <InlineNotice tone="info" title="Receipt ready">
              A PDF record for {receipt.reference} at {usd(receipt.amount)} would be emailed to
              the account address. No file is generated.
            </InlineNotice>
          ) : null}

          {visibleRows.length === 0 ? (
            <div className={styles.emptyState}>
              <p className={styles.emptyTitle}>No rows in this filter yet.</p>
              <p className={styles.emptyBody}>
                Deposits you make above land here. Switch back to all transactions to see
                the full ledger.
              </p>
              <button type="button" className="btn btn-outline" onClick={() => setFilter("all")}>
                Show all transactions
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className={classNames("table", styles.ledgerTable)}>
                <caption className="cg-visually-hidden">
                  Credit and settlement ledger with date, type, ref, tokens processed,
                  signed amount, balance after and row action
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Type</th>
                    <th scope="col">Ref or tx hash</th>
                    <th scope="col" className="num">
                      Tokens processed
                    </th>
                    <th scope="col" className="num">
                      Amount
                    </th>
                    <th scope="col" className="num">
                      Balance after
                    </th>
                    <th scope="col">
                      <span className="cg-visually-hidden">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.items.map((row) => {
                    const isFiat = row.rail === "QRIS" || row.rail === "CARD";
                    const reference = isFiat ? row.reference : shortHash(row.txHash, 6, 6);
                    return (
                      <tr key={row.id}>
                        <td className={classNames("mono", styles.dateCell)}>{row.date}</td>
                        <td>
                          <span className={styles.typeCell}>
                            <StatusChip tone={TYPE_TONE[row.type]} label={row.type} />
                            <span className={styles.railLine}>{row.rail}</span>
                          </span>
                        </td>
                        <td>
                          <span className={styles.hashCell}>
                            <span className={classNames("mono", styles.hashText)}>{reference}</span>
                            <CopyButton
                              value={isFiat ? row.reference : row.txHash}
                              variant="ghost"
                            />
                          </span>
                        </td>
                        <td className="num mono">
                          {row.tokens === 0 ? (
                            <span className="muted">0</span>
                          ) : (
                            compactTokens(row.tokens)
                          )}
                        </td>
                        <td
                          className={classNames(
                            "num",
                            "mono",
                            row.amount > 0 ? styles.amountIn : styles.amountOut,
                          )}
                        >
                          {row.amount > 0 ? `+${usd(row.amount)}` : usd(row.amount)}
                        </td>
                        <td className={classNames("num", "mono", styles.balanceAfter)}>
                          {usd(row.balanceAfter)}
                        </td>
                        <td className={styles.actionCell}>
                          <button
                            type="button"
                            className={styles.receiptButton}
                            onClick={() =>
                              setReceipt({ reference: row.reference, amount: row.amount })
                            }
                          >
                            {row.type === "USAGE SETTLEMENT" ? "Breakdown" : "Receipt"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Pagination
          page={pagedRows.page}
          pageSize={pagedRows.pageSize}
          totalItems={pagedRows.totalItems}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
          pageSizeOptions={[10, 12, 24, 50]}
          itemLabel="ledger entries"
        />
      </section>
    </ConsoleShell>
  );
}
