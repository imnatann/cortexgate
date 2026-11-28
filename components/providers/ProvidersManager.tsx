"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import type { ProviderSettings } from "@/lib/providers/settings";
import { pct } from "@/lib/format";
import AccountsPanel from "./AccountsPanel";
import ModelTable from "./ModelTable";
import ProviderSettingsPanel from "./ProviderSettingsPanel";
import s from "../../app/providers/providers.module.css";

interface ProvidersManagerProps {
  settings: ProviderSettings[];
}

const CHIP: Record<ProviderSettings["missing"], { tone: StatusTone; label: string }> = {
  none: { tone: "success", label: "configured" },
  baseUrl: { tone: "warn", label: "no base url" },
  credential: { tone: "neutral", label: "no key" },
  disabled: { tone: "neutral", label: "disabled" },
};

function baseUrlHost(baseUrl: string): string {
  if (!baseUrl) return "base URL not set";
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

export default function ProvidersManager({ settings }: ProvidersManagerProps) {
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
      <section className={s.panel}>
        <p className={s.empty}>No upstream providers are registered.</p>
      </section>
    );
  }

  const stats = [
    { label: "id", value: active.id },
    { label: "protocol", value: active.protocol },
    { label: "accounts", value: String(active.accounts.length) },
    { label: "ask", value: pct(active.askPct) },
    { label: "base url", value: baseUrlHost(active.baseUrl) },
  ];

  return (
    <section className={s.page}>
      <div className={s.tabs}>
        <div
          className={s.tabList}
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
                className={s.tab}
                aria-selected={selected}
                aria-controls={selected ? `provider-panel-${provider.id}` : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveId(provider.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
              >
                <span>{provider.label}</span>
                <StatusChip tone={chip.tone} label={chip.label} />
              </button>
            );
          })}
        </div>
      </div>

      <section
        className={s.panel}
        role="tabpanel"
        id={`provider-panel-${active.id}`}
        aria-labelledby={`provider-tab-${active.id}`}
      >
        <header className={s.panelHead}>
          <h2 className={s.panelTitle}>{active.label}</h2>
          <dl className={s.statGrid}>
            {stats.map((stat) => (
              <div className={s.statCell} key={stat.label}>
                <dt className={s.statLabel}>{stat.label}</dt>
                <dd className={s.statValue}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </header>

        <ProviderSettingsPanel settings={active} />
        <AccountsPanel provider={active} />
        <ModelTable provider={active} />
      </section>
    </section>
  );
}
