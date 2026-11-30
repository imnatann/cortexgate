"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import type { EgressIpView } from "@/lib/data";
import { pct } from "@/lib/format";
import type { ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";
import AccountsPanel from "./AccountsPanel";
import EgressIpPanel from "./EgressIpPanel";
import ModelTable from "./ModelTable";
import ProviderSettingsPanel from "./ProviderSettingsPanel";

interface ProvidersManagerProps {
  settings: ProviderSettings[];
  egressIps: EgressIpView[];
}

const CHIP: Record<ProviderSettings["missing"], { tone: StatusTone; label: string }> = {
  none: { tone: "success", label: "Active" },
  baseUrl: { tone: "info", label: "Env fallback" },
  credential: { tone: "neutral", label: "Add key" },
  disabled: { tone: "neutral", label: "Disabled" },
};

function baseUrlHost(baseUrl: string): string {
  if (!baseUrl) return "base URL not set";
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

export default function ProvidersManager({ settings, egressIps }: ProvidersManagerProps) {
  const [activeId, setActiveId] = useState(settings[0]?.id ?? "");
  const tabListRef = useRef<HTMLDivElement>(null);
  const active = settings.find((provider) => provider.id === activeId) ?? settings[0];

  function select(id: string) {
    setActiveId(id);
    const index = settings.findIndex((provider) => provider.id === id);
    tabListRef.current
      ?.querySelectorAll<HTMLButtonElement>("[role='tab']")
      ?.[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = settings.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;

    event.preventDefault();
    const target = settings[next];
    if (target) select(target.id);
  }

  if (!active) {
    return (
      <section className={s.page}>
        <EgressIpPanel egressIps={egressIps} settings={settings} />
        <section className={s.panel}>
          <p className={s.empty}>No upstream providers are registered.</p>
        </section>
      </section>
    );
  }

  const stats = [
    { label: "id", value: active.id },
    { label: "protocol", value: active.protocol },
    { label: "accounts", value: String(active.accounts.length) },
    { label: "ip limit", value: `${active.maxAccountsPerIp} / IP` },
    { label: "ask", value: pct(active.askPct) },
    { label: "base url", value: baseUrlHost(active.baseUrl) },
  ];

  return (
    <section className={s.page}>
      <EgressIpPanel egressIps={egressIps} settings={settings} />

      <div
        className={s.providerCardsGrid}
        role="tablist"
        aria-label="Upstream providers"
        ref={tabListRef}
      >
        {settings.map((provider, index) => {
          const selected = provider.id === active.id;
          const chip = CHIP[provider.missing];
          return (
            <button
              key={provider.id}
              type="button"
              role="tab"
              id={`provider-tab-${provider.id}`}
              className={`${s.providerTile} ${selected ? s.providerTileActive : ""}`}
              aria-selected={selected}
              aria-controls={selected ? `provider-panel-${provider.id}` : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(provider.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              <div className={s.providerTileHead}>
                <span className={s.providerTileTitleWrap}>
                  <ProviderIcon provider={provider.id} size={18} />
                  <span className={s.providerTileName}>{provider.label}</span>
                </span>
                <StatusChip tone={chip.tone} label={chip.label} />
              </div>
              <span className={s.providerTileMeta}>
                {provider.accounts.length}{" "}
                {provider.accounts.length === 1 ? "account" : "accounts"} ·{" "}
                {provider.maxAccountsPerIp}/IP · {pct(provider.askPct)} ask ·{" "}
                {provider.protocol}
              </span>
            </button>
          );
        })}
      </div>

      <section
        className={s.panel}
        role="tabpanel"
        id={`provider-panel-${active.id}`}
        aria-labelledby={`provider-tab-${active.id}`}
      >
        <header className={s.panelHead}>
          <div className={s.panelTitleWrap}>
            <ProviderIcon provider={active.id} size={20} />
            <div>
              <h2 className={s.panelTitle}>{active.label}</h2>
              <p className={s.panelSub}>
                Protocol: <code className="mono">{active.protocol}</code> · Endpoint:{" "}
                <code className="mono">{baseUrlHost(active.baseUrl)}</code>
              </p>
            </div>
          </div>
          <dl className={s.statGrid}>
            {stats.map((stat) => (
              <div className={s.statCell} key={stat.label}>
                <dt className={s.statLabel}>{stat.label}</dt>
                <dd className={s.statValue}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </header>

        <ProviderSettingsPanel key={`settings-${active.id}`} settings={active} />
        <AccountsPanel key={`accounts-${active.id}`} provider={active} egressIps={egressIps} />
        <ModelTable key={`models-${active.id}`} provider={active} />
      </section>
    </section>
  );
}
