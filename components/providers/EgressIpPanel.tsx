"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createEgressIp,
  deleteEgressIp,
  probeEgressIp,
  toggleEgressIp,
} from "@/app/providers/actions";
import InlineNotice from "@/components/ui/InlineNotice";
import SelectMenu from "@/components/ui/SelectMenu";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import { GlobeIcon } from "@/components/ui/icons";
import type { EgressIpHealth, EgressIpMode, EgressIpView } from "@/lib/data";
import { ms } from "@/lib/format";
import type { ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";

interface EgressIpPanelProps {
  egressIps: EgressIpView[];
  settings: ProviderSettings[];
}

const HEALTH_TONE: Record<EgressIpHealth, StatusTone> = {
  healthy: "success",
  degraded: "warn",
  offline: "danger",
};

const MODE_OPTIONS = [
  {
    value: "proxy_url",
    label: "Proxy URL",
    hint: "Route outbound requests through HTTP/HTTPS proxy",
  },
  {
    value: "local_interface",
    label: "Local NIC",
    hint: "Bind outbound socket to localAddress",
  },
];

export default function EgressIpPanel({ egressIps, settings }: EgressIpPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "warn";
    title: string;
    detail?: string;
  } | null>(null);

  const [label, setLabel] = useState("");
  const [ipAddress, setIpAddress] = useState("");
  const [region, setRegion] = useState("ap-southeast");
  const [mode, setMode] = useState<EgressIpMode>("proxy_url");
  const [proxyUrl, setProxyUrl] = useState("");
  const [maxAccountsGlobal, setMaxAccountsGlobal] = useState("10");
  const [notes, setNotes] = useState("");

  const enabledCount = egressIps.filter((ip) => ip.enabled).length;
  const healthyCount = egressIps.filter((ip) => ip.healthStatus === "healthy").length;
  const totalAssigned = egressIps.reduce((sum, ip) => sum + (ip.assignedAccountCount ?? 0), 0);

  // Per-IP breakdown across providers so admins immediately see slot occupancy per upstream
  const providerBreakdown = useMemo(() => {
    const map = new Map<string, Array<{ id: string; label: string; used: number; cap: number }>>();
    for (const ip of egressIps) {
      const items: Array<{ id: string; label: string; used: number; cap: number }> = [];
      for (const provider of settings) {
        const used = provider.accounts.filter(
          (acct) => acct.egressIpId === ip.id && acct.status !== "disabled",
        ).length;
        if (used > 0) {
          items.push({
            id: provider.id,
            label: provider.label,
            used,
            cap: provider.maxAccountsPerIp,
          });
        }
      }
      map.set(ip.id, items);
    }
    return map;
  }, [egressIps, settings]);

  async function runIpMutation(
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
          title: "Static IP operation failed",
          detail: res.error ?? "Could not update egress IP pool.",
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
        title: "Static IP operation failed",
        detail: error instanceof Error ? error.message : "Could not update egress IP pool.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    void runIpMutation(
      "create-ip",
      () => createEgressIp(fd),
      `Added Static IP ${label.trim() || ipAddress.trim()}`,
      () => {
        setLabel("");
        setIpAddress("");
        setProxyUrl("");
        setNotes("");
      },
    );
  }

  return (
    <section className={s.card} aria-labelledby="static-egress-ip-heading">
      <div className={s.cardHead}>
        <div>
          <h2 className={s.cardTitle} id="static-egress-ip-heading">
            <GlobeIcon size={16} />
            <span>Static Egress IP Pool</span>
          </h2>
          <p className={s.cardNote}>
            Isolate upstream accounts onto dedicated outbound IPs so providers enforcing max accounts
            per IP never flag or rate-limit shared pools.
          </p>
        </div>
        <span className={s.cardCount}>
          {egressIps.length} {egressIps.length === 1 ? "IP" : "IPs"} configured
        </span>
      </div>

      <dl className={s.ipSummaryStrip} aria-label="Static IP pool summary">
        <div className={s.ipSummaryCell}>
          <dt className={s.ipSummaryLabel}>Configured IPs</dt>
          <dd className={s.ipSummaryValue}>{egressIps.length}</dd>
        </div>
        <div className={s.ipSummaryCell}>
          <dt className={s.ipSummaryLabel}>Enabled</dt>
          <dd className={s.ipSummaryValue}>{enabledCount}</dd>
        </div>
        <div className={s.ipSummaryCell}>
          <dt className={s.ipSummaryLabel}>Healthy</dt>
          <dd className={s.ipSummaryValue}>{healthyCount}</dd>
        </div>
        <div className={s.ipSummaryCell}>
          <dt className={s.ipSummaryLabel}>Assigned Accounts</dt>
          <dd className={s.ipSummaryValue}>{totalAssigned}</dd>
        </div>
      </dl>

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

      {egressIps.length === 0 ? (
        <p className={s.empty}>
          No static egress IPs configured yet. Add a proxy URL or local network interface below.
        </p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Label</th>
                <th scope="col">IP Address</th>
                <th scope="col">Region</th>
                <th scope="col">Mode & Proxy</th>
                <th scope="col">Health & Latency</th>
                <th scope="col">Assigned Accounts</th>
                <th scope="col">
                  <span className="cg-visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {egressIps.map((ip) => {
                const breakdown = providerBreakdown.get(ip.id) ?? [];
                const probeBusy = busyKey === `probe:${ip.id}` || isPending;
                const toggleBusy = busyKey === `toggle:${ip.id}` || isPending;
                const deleteBusy = busyKey === `delete:${ip.id}` || isPending;
                return (
                  <tr key={ip.id}>
                    <td>
                      <span className={s.labelCell}>{ip.label}</span>
                      {ip.notes ? <span className={s.ipSubText}>{ip.notes}</span> : null}
                    </td>
                    <td className={`${s.monoCell} mono`}>{ip.ipAddress}</td>
                    <td className={`${s.monoCell} mono`}>{ip.region}</td>
                    <td>
                      <div className={s.ipTagRow}>
                        <StatusChip
                          tone={ip.mode === "proxy_url" ? "info" : "neutral"}
                          label={ip.mode === "proxy_url" ? "Proxy" : "Local NIC"}
                        />
                        {!ip.enabled ? <StatusChip tone="neutral" label="Disabled" /> : null}
                      </div>
                      <span className={`${s.ipSubText} mono`}>
                        {ip.mode === "proxy_url"
                          ? ip.maskedProxyUrl ?? "proxy URL unset"
                          : `bind localAddress ${ip.ipAddress}`}
                      </span>
                    </td>
                    <td>
                      <div className={s.ipTagRow}>
                        <StatusChip
                          tone={HEALTH_TONE[ip.healthStatus]}
                          label={ip.healthStatus}
                          dot
                        />
                        <span className={s.ipTag}>
                          {ip.lastLatencyMs !== null ? ms(ip.lastLatencyMs) : "--"}
                        </span>
                      </div>
                      {ip.lastCheckedAt ? (
                        <span className={`${s.ipSubText} mono`}>
                          {ip.lastCheckedAt.slice(0, 16).replace("T", " ")}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span className={`${s.monoCell} mono`}>
                        {ip.assignedAccountCount ?? 0} / {ip.maxAccountsGlobal} global
                      </span>
                      {breakdown.length > 0 ? (
                        <div className={s.ipTagRow}>
                          {breakdown.map((item) => (
                            <span className={s.ipTag} key={item.id}>
                              {item.label}: {item.used}/{item.cap}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <div className={s.actions}>
                        <button
                          type="button"
                          className={`btn btn-outline ${s.compactBtn}`}
                          disabled={probeBusy}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("id", ip.id);
                            void runIpMutation(
                              `probe:${ip.id}`,
                              () => probeEgressIp(fd),
                              `Probed ${ip.label}`,
                            );
                          }}
                        >
                          {busyKey === `probe:${ip.id}` ? "Probing..." : "Probe IP"}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-ghost ${s.compactBtn}`}
                          disabled={toggleBusy}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("id", ip.id);
                            fd.set("enabled", ip.enabled ? "false" : "true");
                            void runIpMutation(
                              `toggle:${ip.id}`,
                              () => toggleEgressIp(fd),
                              `${ip.enabled ? "Disabled" : "Enabled"} ${ip.label}`,
                            );
                          }}
                        >
                          {ip.enabled ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-ghost ${s.compactBtn}`}
                          disabled={deleteBusy}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("id", ip.id);
                            void runIpMutation(
                              `delete:${ip.id}`,
                              () => deleteEgressIp(fd),
                              `Removed Static IP ${ip.label}`,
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

      <form className={s.ipFormSection} onSubmit={handleCreate}>
        <div className={s.ipFormHead}>
          <h3 className={s.ipFormTitle}>Add Static IP</h3>
          <span className={s.hint}>
            Proxy credentials are sealed at rest with AES-256-GCM when CORTEXGATE_SECRET is set.
          </span>
        </div>

        <div className={s.ipFormGridTop}>
          <div className="field">
            <label htmlFor="egress-ip-label">Label</label>
            <input
              id="egress-ip-label"
              name="label"
              className="input"
              placeholder="SGP Edge Static 02"
              value={label}
              onChange={(e) => setLabel(e.currentTarget.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="egress-ip-address">IP Address</label>
            <input
              id="egress-ip-address"
              name="ipAddress"
              className="input mono"
              placeholder="203.0.113.88"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.currentTarget.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="egress-ip-region">Region</label>
            <input
              id="egress-ip-region"
              name="region"
              className="input mono"
              placeholder="ap-southeast"
              value={region}
              onChange={(e) => setRegion(e.currentTarget.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="egress-ip-mode">Transport Mode</label>
            <SelectMenu
              id="egress-ip-mode"
              name="mode"
              ariaLabel="Transport mode"
              value={mode}
              onChange={(val) => setMode(val as EgressIpMode)}
              options={MODE_OPTIONS}
            />
          </div>
        </div>

        <div className={s.ipFormGridBottom}>
          <div className="field">
            <label htmlFor="egress-ip-proxy-url">
              Proxy URL {mode === "local_interface" ? "(not used for Local NIC)" : ""}
            </label>
            <input
              id="egress-ip-proxy-url"
              name="proxyUrl"
              type="password"
              autoComplete="off"
              className="input mono"
              placeholder={
                mode === "proxy_url"
                  ? "http://user:pass@203.0.113.88:8080"
                  : "Local interface mode binds directly"
              }
              value={mode === "proxy_url" ? proxyUrl : ""}
              onChange={(e) => setProxyUrl(e.currentTarget.value)}
              disabled={mode === "local_interface"}
              required={mode === "proxy_url"}
            />
          </div>

          <div className="field">
            <label htmlFor="egress-ip-global-cap">Global Max Accounts</label>
            <input
              id="egress-ip-global-cap"
              name="maxAccountsGlobal"
              type="number"
              min={1}
              max={100}
              step={1}
              className="input mono"
              value={maxAccountsGlobal}
              onChange={(e) => setMaxAccountsGlobal(e.currentTarget.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="egress-ip-notes">Notes</label>
            <input
              id="egress-ip-notes"
              name="notes"
              className="input"
              placeholder="Dedicated NAT gateway"
              value={notes}
              onChange={(e) => setNotes(e.currentTarget.value)}
            />
          </div>

          <button
            type="submit"
            className="btn btn-solid"
            disabled={busyKey === "create-ip" || isPending}
          >
            {busyKey === "create-ip" ? "Adding..." : "+ Add Static IP"}
          </button>
        </div>
      </form>
    </section>
  );
}
