"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addAccount,
  assignAccountIp,
  autoBalanceProviderIps,
  bulkAddAccounts,
  deleteAccount,
  finishConnect,
  setAccountStatus,
  startConnect,
} from "@/app/providers/actions";
import InlineNotice from "@/components/ui/InlineNotice";
import SelectMenu, { type SelectOption } from "@/components/ui/SelectMenu";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import type { EgressIpView } from "@/lib/data";
import { usd } from "@/lib/format";
import type { AccountView, ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";

interface AccountsPanelProps {
  provider: ProviderSettings;
  egressIps: EgressIpView[];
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

function stateFromAuthUrl(authUrl: string): string {
  if (!authUrl) return "";
  try {
    return new URL(authUrl).searchParams.get("state") ?? "";
  } catch {
    return "";
  }
}

export default function AccountsPanel({ provider, egressIps }: AccountsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "warn";
    title: string;
    detail?: string;
  } | null>(null);

  const [newLabel, setNewLabel] = useState("");
  const [newCredential, setNewCredential] = useState("");
  const [newIpId, setNewIpId] = useState("");
  const [bulkPayload, setBulkPayload] = useState("");
  const [bulkIpId, setBulkIpId] = useState("");
  const [bulkAutoBalance, setBulkAutoBalance] = useState(true);

  const canConnect =
    provider.protocol === "openai" &&
    (provider.id === "codebuddy" || provider.id === "codebuddy-cn");

  const [authUrl, startConnectAction] = useActionState(
    async (_previous: string, formData: FormData) => startConnect(formData),
    "",
  );
  const [connectState, finishConnectAction] = useActionState(
    async (_previous: string, formData: FormData) => finishConnect(formData),
    "",
  );
  const stateParam = stateFromAuthUrl(authUrl);

  // Count non-disabled accounts pinned per Static IP for THIS provider
  const activeCountByIp = useMemo(() => {
    const counts = new Map<string, number>();
    for (const acct of provider.accounts) {
      if (acct.status === "disabled" || !acct.egressIpId) continue;
      counts.set(acct.egressIpId, (counts.get(acct.egressIpId) ?? 0) + 1);
    }
    return counts;
  }, [provider.accounts]);

  const unassignedActiveCount = useMemo(
    () =>
      provider.accounts.filter((acct) => !acct.egressIpId && acct.status !== "disabled").length,
    [provider.accounts],
  );

  const ipOptions: SelectOption[] = useMemo(() => {
    const baseOption: SelectOption = {
      value: "",
      label: provider.requireStaticIp
        ? "Auto-pick free Static IP"
        : "Unassigned (default egress)",
      hint: provider.requireStaticIp
        ? "Require Static IP is active on this provider"
        : "No dedicated outbound IP pinned",
    };

    const mapped = egressIps.map((ip) => {
      const used = activeCountByIp.get(ip.id) ?? 0;
      const isFull = used >= provider.maxAccountsPerIp;
      return {
        value: ip.id,
        label: `${ip.label} (${ip.ipAddress}) · ${used}/${provider.maxAccountsPerIp}`,
        hint: `${ip.region} · ${ip.mode === "proxy_url" ? "Proxy" : "Local NIC"}`,
        badge: !ip.enabled ? "PAUSED" : isFull ? "FULL" : `${used}/${provider.maxAccountsPerIp}`,
      };
    });

    return [baseOption, ...mapped];
  }, [egressIps, activeCountByIp, provider.maxAccountsPerIp, provider.requireStaticIp]);

  const rowIpOptions: SelectOption[] = useMemo(() => {
    const unassigned: SelectOption = {
      value: "",
      label: "Unassigned",
      hint: "Default gateway egress",
    };
    const mapped = egressIps.map((ip) => {
      const used = activeCountByIp.get(ip.id) ?? 0;
      const isFull = used >= provider.maxAccountsPerIp;
      return {
        value: ip.id,
        label: `${ip.label} (${ip.ipAddress})`,
        hint: `${used}/${provider.maxAccountsPerIp} slots · ${ip.region}`,
        badge: !ip.enabled ? "PAUSED" : isFull ? "FULL" : `${used}/${provider.maxAccountsPerIp}`,
      };
    });
    return [unassigned, ...mapped];
  }, [egressIps, activeCountByIp, provider.maxAccountsPerIp]);

  async function runAccountAction(
    key: string,
    fn: () => Promise<{ ok: boolean; error?: string } | void>,
    successTitle: string,
    onSuccess?: () => void,
  ) {
    setBusyKey(key);
    setNotice(null);
    try {
      const res = await fn();
      if (res && typeof res === "object" && "ok" in res && !res.ok) {
        setNotice({
          tone: "warn",
          title: "Account update rejected",
          detail: res.error ?? "Could not complete account operation.",
        });
        return;
      }
      onSuccess?.();
      setNotice({ tone: "success", title: successTitle });
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      setNotice({
        tone: "warn",
        title: "Account update rejected",
        detail: error instanceof Error ? error.message : "Could not complete account operation.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  function handleAddAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    void runAccountAction(
      "add-account",
      () => addAccount(fd),
      `Added account ${newLabel.trim()}`,
      () => {
        setNewLabel("");
        setNewCredential("");
      },
    );
  }

  function handleBulkImport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    void runAccountAction(
      "bulk-import",
      () => bulkAddAccounts(fd),
      "Imported bulk accounts",
      () => {
        setBulkPayload("");
      },
    );
  }

  return (
    <section className={s.card} aria-labelledby="provider-accounts-heading">
      <div className={s.cardHead}>
        <div>
          <h3 className={s.cardTitle} id="provider-accounts-heading">
            Accounts
          </h3>
          <p className={s.cardNote}>
            Credentials stay masked. Active accounts route via their pinned Static IP respecting the{" "}
            <span className="mono">{provider.maxAccountsPerIp}/IP</span> isolation cap.
          </p>
        </div>
        <span className={s.cardCount}>
          {provider.accounts.length}{" "}
          {provider.accounts.length === 1 ? "account" : "accounts"}
        </span>
      </div>

      <div className={s.capacityStrip} aria-label="Per-IP capacity strip">
        <div className={s.capacityHead}>
          <h4 className={s.capacityTitle}>
            Per-IP Slot Occupancy ({provider.label} cap: {provider.maxAccountsPerIp}/IP)
          </h4>
          <button
            type="button"
            className={`btn btn-outline ${s.compactBtn}`}
            disabled={
              unassignedActiveCount === 0 ||
              egressIps.length === 0 ||
              busyKey === "auto-balance" ||
              isPending
            }
            onClick={() => {
              const fd = new FormData();
              fd.set("providerId", provider.id);
              void runAccountAction(
                "auto-balance",
                () => autoBalanceProviderIps(fd),
                `Auto-balanced unassigned accounts across free Static IPs`,
              );
            }}
          >
            {busyKey === "auto-balance"
              ? "Balancing..."
              : `Auto-balance unassigned (${unassignedActiveCount})`}
          </button>
        </div>

        {egressIps.length === 0 ? (
          <p className={s.hint}>
            No Static IPs available yet. Add one in the Static Egress IP Pool section above.
          </p>
        ) : (
          <div className={s.capacityList}>
            {egressIps.map((ip) => {
              const used = activeCountByIp.get(ip.id) ?? 0;
              const isFull = used >= provider.maxAccountsPerIp;
              return (
                <div
                  key={ip.id}
                  className={`${s.capacityPill} ${isFull ? s.capacityPillFull : ""}`}
                >
                  <span>{ip.label}</span>
                  <span className={s.capacitySlots}>
                    {used}/{provider.maxAccountsPerIp} slots
                  </span>
                  {!ip.enabled ? (
                    <StatusChip tone="neutral" label="PAUSED" />
                  ) : isFull ? (
                    <StatusChip tone="warn" label="FULL" />
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {notice ? (
        <div className={s.noticeWrap}>
          <InlineNotice tone={notice.tone} title={notice.title}>
            <div className={s.noticeRow}>
              {notice.detail ? <span>{notice.detail}</span> : null}
              <button
                type="button"
                className={`btn btn-ghost ${s.compactBtn}`}
                onClick={() => setNotice(null)}
              >
                Dismiss
              </button>
            </div>
          </InlineNotice>
        </div>
      ) : null}

      {canConnect ? (
        <div className={s.cardBody}>
          <div className="stack">
            <div className={s.oauthBar}>
              <form action={startConnectAction}>
                <input type="hidden" name="providerId" value={provider.id} />
                <button type="submit" className="btn btn-outline">
                  Start sign-in
                </button>
              </form>
              <form action={finishConnectAction} className={s.oauthFinishForm}>
                <input type="hidden" name="providerId" value={provider.id} />
                <label className="cg-visually-hidden" htmlFor="provider-connect-state">
                  Returned OAuth state token
                </label>
                <input
                  className={`input ${s.oauthStateInput}`}
                  id="provider-connect-state"
                  name="state"
                  key={stateParam}
                  defaultValue={stateParam}
                  placeholder="Paste state parameter from callback URL"
                  required
                />
                <button type="submit" className="btn btn-solid">
                  Finish sign-in
                </button>
              </form>
            </div>
            {authUrl ? (
              <p className={s.hint}>
                Open{" "}
                <a
                  className="mono"
                  href={authUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {authUrl}
                </a>{" "}
                and sign in, then press Finish sign-in.
              </p>
            ) : null}
            {connectState ? (
              <p className={s.hint} role="status">
                {connectState === "connected"
                  ? "Connected: the account is listed below."
                  : "Waiting: the sign-in has not completed yet. Press Finish again."}
              </p>
            ) : null}
            <p className={s.hint}>
              OAuth sign-in is enabled for CodeBuddy; other upstreams use direct credential import below.
            </p>
          </div>
        </div>
      ) : null}

      <div className={s.cardBody}>
        <form onSubmit={handleAddAccount} className={s.addAccountRow}>
          <input type="hidden" name="providerId" value={provider.id} />
          <div className="field">
            <label htmlFor="provider-account-label">Label</label>
            <input
              className="input"
              id="provider-account-label"
              name="label"
              placeholder="Primary account"
              value={newLabel}
              onChange={(e) => setNewLabel(e.currentTarget.value)}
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
              value={newCredential}
              onChange={(e) => setNewCredential(e.currentTarget.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="provider-account-egress-ip">Static IP</label>
            <SelectMenu
              id="provider-account-egress-ip"
              name="egressIpId"
              ariaLabel="Static IP for new account"
              value={newIpId}
              onChange={setNewIpId}
              options={ipOptions}
            />
          </div>
          <button
            type="submit"
            className="btn btn-solid"
            disabled={busyKey === "add-account" || isPending}
          >
            {busyKey === "add-account" ? "Adding..." : "Add account"}
          </button>
        </form>
      </div>

      <details className={s.bulk}>
        <summary className={s.bulkSummary}>Bulk paste accounts</summary>
        <form onSubmit={handleBulkImport} className={s.bulkBody}>
          <input type="hidden" name="providerId" value={provider.id} />
          <label htmlFor="provider-bulk-payload">JSON payload</label>
          <textarea
            className={`input ${s.bulkTextarea}`}
            id="provider-bulk-payload"
            name="payload"
            placeholder={BULK_PLACEHOLDER}
            value={bulkPayload}
            onChange={(e) => setBulkPayload(e.currentTarget.value)}
            required
          />

          <div className={s.bulkControlsRow}>
            <label className={s.checkboxLabel}>
              <input
                type="checkbox"
                className={s.checkbox}
                name="autoBalance"
                value="on"
                checked={bulkAutoBalance}
                onChange={(e) => setBulkAutoBalance(e.currentTarget.checked)}
              />
              <span>Auto-distribute across free Static IPs</span>
            </label>

            <div className="field">
              <label htmlFor="provider-bulk-egress-ip">
                Target Static IP {bulkAutoBalance ? "(disabled while auto-distributing)" : ""}
              </label>
              <SelectMenu
                id="provider-bulk-egress-ip"
                name="egressIpId"
                ariaLabel="Target Static IP for bulk import"
                value={bulkAutoBalance ? "" : bulkIpId}
                onChange={setBulkIpId}
                disabled={bulkAutoBalance}
                options={ipOptions}
              />
            </div>
          </div>

          <p className={s.hint}>
            Accepts an array of credential strings, an array of{" "}
            <code>{`{ credential }`}</code> or <code>{`{ accessToken }`}</code>{" "}
            objects, a single object, or <code>{`{ "accounts": [...] }`}</code>.
            Duplicates already stored for this provider are skipped.
          </p>
          <div>
            <button
              type="submit"
              className="btn btn-outline"
              disabled={busyKey === "bulk-import" || isPending}
            >
              {busyKey === "bulk-import" ? "Importing..." : "Import accounts"}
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
                <th scope="col">Static IP</th>
                <th scope="col">Usage Stats</th>
                <th scope="col">Plan</th>
                <th scope="col" className={s.num}>
                  Earnings
                </th>
                <th scope="col">Last checked</th>
                <th scope="col">Expires</th>
                <th scope="col">
                  <span className="cg-visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {provider.accounts.map((account) => {
                const assignBusy = busyKey === `assign:${account.id}` || isPending;
                const toggleBusy = busyKey === `status:${account.id}` || isPending;
                const deleteBusy = busyKey === `delete:${account.id}` || isPending;
                return (
                  <tr key={account.id}>
                    <td className={s.labelCell}>{account.label}</td>
                    <td className={`${s.monoCell} mono`}>{account.maskedCredential}</td>
                    <td>
                      <StatusChip
                        tone={STATUS_TONE[account.status]}
                        label={account.status}
                      />
                    </td>
                    <td className={s.ipSelectCell}>
                      <SelectMenu
                        ariaLabel={`Assign Static IP for ${account.label}`}
                        size="sm"
                        minMenuWidth={240}
                        disabled={assignBusy}
                        value={account.egressIpId ?? ""}
                        onChange={(nextIpId) => {
                          const fd = new FormData();
                          fd.set("accountId", account.id);
                          fd.set("egressIpId", nextIpId);
                          void runAccountAction(
                            `assign:${account.id}`,
                            () => assignAccountIp(fd),
                            nextIpId
                              ? `Pinned ${account.label} to Static IP`
                              : `Unassigned Static IP from ${account.label}`,
                          );
                        }}
                        options={rowIpOptions}
                      />
                    </td>
                    <td>
                      <div className={s.usageStack}>
                        <span className={s.usagePrimary}>
                          {account.requestsServed} req ·{" "}
                          <span className={account.rateLimitHits > 0 ? s.usageWarn : undefined}>
                            {account.rateLimitHits} 429
                          </span>
                        </span>
                        <span className={s.ipSubText}>{account.usageNote}</span>
                      </div>
                    </td>
                    <td>{account.plan}</td>
                    <td className={s.num}>{usd(account.earnings)}</td>
                    <td className={s.monoCell}>{account.lastChecked || "--"}</td>
                    <td className={s.monoCell}>
                      {account.expiresAt
                        ? account.expiresAt.slice(0, 16).replace("T", " ")
                        : "no expiry"}
                    </td>
                    <td>
                      <div className={s.actions}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={toggleBusy}
                          onClick={() => {
                            const nextStatus =
                              account.status === "enabled" ? "disabled" : "enabled";
                            const fd = new FormData();
                            fd.set("id", account.id);
                            fd.set("status", nextStatus);
                            void runAccountAction(
                              `status:${account.id}`,
                              () => setAccountStatus(fd),
                              `${nextStatus === "enabled" ? "Enabled" : "Disabled"} ${account.label}`,
                            );
                          }}
                        >
                          {account.status === "enabled" ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={deleteBusy}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("id", account.id);
                            void runAccountAction(
                              `delete:${account.id}`,
                              () => deleteAccount(fd),
                              `Deleted account ${account.label}`,
                            );
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
