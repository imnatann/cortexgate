"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveProviderSettings } from "@/app/providers/actions";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import InlineNotice from "@/components/ui/InlineNotice";
import SelectMenu from "@/components/ui/SelectMenu";
import Toggle from "@/components/ui/Toggle";
import type { IpStrategy } from "@/lib/data";
import type { ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";

interface ProviderSettingsPanelProps {
  settings: ProviderSettings;
}

const IP_STRATEGY_OPTIONS = [
  {
    value: "strict_sticky",
    label: "Strict sticky",
    hint: "Bind each account strictly to its assigned Static IP",
  },
  {
    value: "round_robin",
    label: "Round robin",
    hint: "Cycle evenly across eligible enabled accounts",
  },
  {
    value: "least_loaded",
    label: "Least loaded",
    hint: "Prefer the account with fewest served requests",
  },
];

function statusLabel(settings: ProviderSettings): string {
  if (!settings.configured) {
    if (settings.missing === "baseUrl")
      return `Base URL is empty · set it below or ${settings.envPrefix}_BASE_URL`;
    if (settings.missing === "credential")
      return `No enabled account · add one below or ${settings.envPrefix}_API_KEY`;
    return "Provider is disabled · enable it below";
  }
  return settings.source === "env"
    ? "Configured via environment"
    : "Configured via workspace database";
}

export default function ProviderSettingsPanel({ settings }: ProviderSettingsPanelProps) {
  const router = useRouter();
  const id = `provider-settings-${settings.id}`;
  const [enabled, setEnabled] = useState(settings.enabled);
  const [requireStaticIp, setRequireStaticIp] = useState(settings.requireStaticIp);
  const [ipStrategy, setIpStrategy] = useState<IpStrategy>(settings.ipStrategy);
  const [saving, setSaving] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{
    tone: "success" | "warn";
    title: string;
    detail?: string;
  } | null>(null);

  useEffect(() => {
    setEnabled(settings.enabled);
    setRequireStaticIp(settings.requireStaticIp);
    setIpStrategy(settings.ipStrategy);
  }, [settings.id, settings.enabled, settings.requireStaticIp, settings.ipStrategy]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setSaving(true);
    setNotice(null);
    try {
      const res = (await saveProviderSettings(fd)) as { ok: boolean; error?: string } | void;
      if (res && typeof res === "object" && "ok" in res && !res.ok) {
        setNotice({
          tone: "warn",
          title: "Could not save provider settings",
          detail: res.error ?? "Validation failed.",
        });
        return;
      }
      setNotice({
        tone: "success",
        title: `Saved settings for ${settings.label}`,
      });
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      setNotice({
        tone: "warn",
        title: "Could not save provider settings",
        detail: error instanceof Error ? error.message : "Validation failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={s.card} aria-labelledby={`${id}-heading`}>
      <div className={s.cardHead}>
        <div>
          <h3 className={s.cardTitle} id={`${id}-heading`}>
            <ProviderIcon provider={settings.id} size={16} />
            <span>{settings.label} Settings</span>
          </h3>
          <p className={s.cardNote}>{statusLabel(settings)}</p>
        </div>
        <span className={s.cardCount}>
          {enabled ? "Active adapter" : "Adapter paused"}
        </span>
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

      <form onSubmit={handleSubmit} className={`${s.cardBody} ${s.settingsForm}`}>
        <input type="hidden" name="providerId" value={settings.id} />
        <input type="hidden" name="enabled" value={enabled ? "on" : "off"} />
        <input
          type="hidden"
          name="requireStaticIp"
          value={requireStaticIp ? "on" : "off"}
        />

        <div className={s.settingsGrid}>
          <div className="field">
            <label htmlFor={`${id}-base-url`}>Base URL</label>
            <input
              className="input"
              id={`${id}-base-url`}
              name="baseUrl"
              type="url"
              defaultValue={settings.baseUrlOverride}
              placeholder={`https://${settings.envPrefix}_BASE_URL`}
            />
            <p className="field-hint">
              {settings.baseUrlOverride === "" && settings.baseUrl !== ""
                ? `Fallback active: ${settings.baseUrl}`
                : `Empty falls back to ${settings.envPrefix}_BASE_URL.`}
            </p>
          </div>

          <div className="field">
            <label htmlFor={`${id}-ask`}>Ask %</label>
            <input
              className="input mono"
              id={`${id}-ask`}
              name="askPct"
              type="number"
              min={50}
              max={99.9}
              step={0.1}
              defaultValue={settings.askPct}
            />
            <p className="field-hint">50 to 99.9% of list rate</p>
          </div>

          <div className="field">
            <label htmlFor={`${id}-concurrent`}>Max concurrency</label>
            <input
              className="input mono"
              id={`${id}-concurrent`}
              name="maxConcurrent"
              type="number"
              min={1}
              max={64}
              step={1}
              defaultValue={settings.maxConcurrent}
            />
            <p className="field-hint">1 to 64 parallel requests</p>
          </div>
        </div>

        <div className={s.settingsIpGrid}>
          <div className="field">
            <label htmlFor={`${id}-max-accounts-ip`}>Max accounts / IP</label>
            <input
              className="input mono"
              id={`${id}-max-accounts-ip`}
              name="maxAccountsPerIp"
              type="number"
              min={1}
              max={50}
              step={1}
              defaultValue={settings.maxAccountsPerIp}
            />
            <p className="field-hint">1 to 50 active accounts per Static IP</p>
          </div>

          <div className="field">
            <label htmlFor={`${id}-ip-strategy`}>IP Routing Strategy</label>
            <SelectMenu
              id={`${id}-ip-strategy`}
              name="ipStrategy"
              ariaLabel="IP Routing Strategy"
              value={ipStrategy}
              onChange={(val) => setIpStrategy(val as IpStrategy)}
              options={IP_STRATEGY_OPTIONS}
            />
            <p className="field-hint">Controls how eligible accounts are picked</p>
          </div>

          <div className={s.settingsRequireToggle}>
            <Toggle
              checked={requireStaticIp}
              onChange={setRequireStaticIp}
              label="Require Static IP"
              description="Only dispatch requests through accounts pinned to an enabled Static IP."
            />
          </div>
        </div>

        <div className={s.settingsFoot}>
          <div className={s.settingsToggleWrap}>
            <Toggle
              checked={enabled}
              onChange={setEnabled}
              label={`Enable ${settings.label} routing`}
            />
            <span className={s.settingsToggleSub}>
              {enabled
                ? "Traffic routes across enabled accounts respecting your concurrency and IP isolation caps."
                : "Requests bypass this upstream until re-enabled."}
            </span>
          </div>

          <button
            type="submit"
            className={`btn btn-solid ${s.saveBtn}`}
            disabled={saving || isPending}
          >
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </form>
    </section>
  );
}
