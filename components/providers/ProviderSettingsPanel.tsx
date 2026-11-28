"use client";

import { saveProviderSettings } from "@/app/providers/actions";
import type { ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";

interface ProviderSettingsPanelProps {
  settings: ProviderSettings;
}

function statusLabel(settings: ProviderSettings): string {
  if (!settings.configured) {
    if (settings.missing === "baseUrl")
      return `Base URL is empty — set it below or ${settings.envPrefix}_BASE_URL`;
    if (settings.missing === "credential")
      return `No enabled account — add one below or ${settings.envPrefix}_API_KEY`;
    return "Provider is disabled — enable it below";
  }
  return settings.source === "env" ? "configured via env" : "configured via database";
}

export default function ProviderSettingsPanel({ settings }: ProviderSettingsPanelProps) {
  const id = `provider-settings-${settings.id}`;

  return (
    <section className={s.card} aria-labelledby={`${id}-heading`}>
      <div className={s.cardHead}>
        <div>
          <h3 className={s.cardTitle} id={`${id}-heading`}>
            Settings
          </h3>
          <p className={s.cardNote}>{statusLabel(settings)}</p>
        </div>
      </div>

      <form action={saveProviderSettings} className={`${s.cardBody} ${s.settingsGrid}`}>
        <input type="hidden" name="providerId" value={settings.id} />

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
            Empty falls back to {settings.envPrefix}_BASE_URL.
          </p>
          {settings.baseUrlOverride === "" && settings.baseUrl !== "" && (
            <p className="field-hint">Currently using {settings.baseUrl}</p>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${id}-ask`}>Ask %</label>
          <input
            className="input"
            id={`${id}-ask`}
            name="askPct"
            type="number"
            min={50}
            max={99.9}
            step={0.1}
            defaultValue={settings.askPct}
          />
        </div>

        <div className="field">
          <label htmlFor={`${id}-concurrent`}>Max concurrency</label>
          <input
            className="input"
            id={`${id}-concurrent`}
            name="maxConcurrent"
            type="number"
            min={1}
            max={64}
            step={1}
            defaultValue={settings.maxConcurrent}
          />
        </div>

        <div className={s.settingsCheck}>
          <input
            className={s.checkbox}
            id={`${id}-enabled`}
            name="enabled"
            type="checkbox"
            defaultChecked={settings.enabled}
          />
          <label htmlFor={`${id}-enabled`}>Enabled</label>
        </div>

        <button type="submit" className="btn btn-solid">
          Save settings
        </button>
      </form>
    </section>
  );
}
