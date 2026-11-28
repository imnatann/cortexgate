"use client";

import {
  addAccount,
  bulkAddAccounts,
  deleteAccount,
  setAccountStatus,
} from "@/app/providers/actions";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import { usd } from "@/lib/format";
import type { AccountView, ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";

interface AccountsPanelProps {
  provider: ProviderSettings;
}

const STATUS_TONE: Record<AccountView["status"], StatusTone> = {
  enabled: "success",
  disabled: "neutral",
  invalid: "warn",
};

const BULK_PLACEHOLDER = `[
  "sk-live-...",
  { "credential": "sk-live-..." },
  { "accessToken": "..." },
  { "accounts": [{ "credential": "..." }] }
]`;

export default function AccountsPanel({ provider }: AccountsPanelProps) {
  return (
    <section className={s.card} aria-labelledby="provider-accounts-heading">
      <div className={s.cardHead}>
        <div>
          <h3 className={s.cardTitle} id="provider-accounts-heading">
            Accounts
          </h3>
          <p className={s.cardNote}>
            Credentials stay masked. The first enabled account serves requests;
            the rest wait in order.
          </p>
        </div>
        <span className={s.cardCount}>
          {provider.accounts.length} {provider.accounts.length === 1 ? "account" : "accounts"}
        </span>
      </div>

      <div className={s.cardBody}>
        <form action={addAccount} className={s.formRow}>
          <input type="hidden" name="providerId" value={provider.id} />
          <div className="field">
            <label htmlFor="provider-account-label">Label</label>
            <input
              className="input"
              id="provider-account-label"
              name="label"
              placeholder="Primary account"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="provider-account-credential">Credential</label>
            <input
              className="input"
              id="provider-account-credential"
              name="credential"
              type="password"
              autoComplete="off"
              placeholder="sk-live-..."
              required
            />
          </div>
          <button type="submit" className="btn btn-solid">
            Add account
          </button>
        </form>
      </div>

      <details className={s.bulk}>
        <summary className={s.bulkSummary}>Bulk paste accounts</summary>
        <form action={bulkAddAccounts} className={s.bulkBody}>
          <input type="hidden" name="providerId" value={provider.id} />
          <label htmlFor="provider-bulk-payload">JSON payload</label>
          <textarea
            className={`input ${s.bulkTextarea}`}
            id="provider-bulk-payload"
            name="payload"
            placeholder={BULK_PLACEHOLDER}
            required
          />
          <p className={s.hint}>
            Accepts an array of credential strings, an array of{" "}
            <code>{`{ credential }`}</code> or <code>{`{ accessToken }`}</code>{" "}
            objects, a single object, or <code>{`{ "accounts": [...] }`}</code>.
            Duplicates already stored for this provider are skipped.
          </p>
          <div>
            <button type="submit" className="btn btn-outline">
              Import accounts
            </button>
          </div>
        </form>
      </details>

      {provider.accounts.length === 0 ? (
        <p className={s.empty}>No accounts yet. Add one above or paste a batch.</p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Label</th>
                <th scope="col">Credential</th>
                <th scope="col">Status</th>
                <th scope="col">Plan</th>
                <th scope="col">Usage</th>
                <th scope="col" className={s.num}>
                  Earnings
                </th>
                <th scope="col">Last checked</th>
                <th scope="col">
                  <span className="cg-visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {provider.accounts.map((account) => (
                <tr key={account.id}>
                  <td className={s.labelCell}>{account.label}</td>
                  <td className={`${s.monoCell} mono`}>{account.maskedCredential}</td>
                  <td>
                    <StatusChip
                      tone={STATUS_TONE[account.status]}
                      label={account.status}
                    />
                  </td>
                  <td>{account.plan}</td>
                  <td className={s.noteCell}>{account.usageNote}</td>
                  <td className={s.num}>{usd(account.earnings)}</td>
                  <td className={s.monoCell}>{account.lastChecked || "—"}</td>
                  <td>
                    <div className={s.actions}>
                      <form action={setAccountStatus}>
                        <input type="hidden" name="id" value={account.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={account.status === "enabled" ? "disabled" : "enabled"}
                        />
                        <button type="submit" className="btn btn-ghost">
                          {account.status === "enabled" ? "Disable" : "Enable"}
                        </button>
                      </form>
                      <form action={deleteAccount}>
                        <input type="hidden" name="id" value={account.id} />
                        <button type="submit" className="btn btn-ghost">
                          Delete
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
