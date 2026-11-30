"use client";

import { useState } from "react";
import { ProviderIcon } from "@/components/brand/ProviderIcon";
import { useToast } from "@/components/ui/ToastProvider";
import type { ProviderSettings } from "@/lib/providers/settings";
import styles from "@/app/status/status.module.css";

function hostOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return "env fallback";
  }
}

async function copyText(value: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback below when clipboard API is blocked.
    }
  }
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = value;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

export default function AdaptersSection({ settings }: { settings: ProviderSettings[] }) {
  const { pushToast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopyEnv(adapter: ProviderSettings) {
    const snippet = [
      `${adapter.envPrefix}_BASE_URL=${adapter.baseUrl || "https://api.cortexgate.ai/v1"}`,
      `${adapter.envPrefix}_API_KEY=<pool_secret_token>`,
    ].join("\n");
    const ok = await copyText(snippet);
    if (ok) {
      setCopiedId(adapter.id);
      pushToast(`Copied ${adapter.label} .env block`, "success");
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === adapter.id ? null : cur));
      }, 1800);
    } else {
      pushToast(`Unable to copy ${adapter.label} snippet automatically`, "warn");
    }
  }

  return (
    <div className={styles.adaptersGrid}>
      {settings.map((adapter) => {
        const accountCount = adapter.accounts.length;
        const host = hostOf(adapter.baseUrl);
        const isCopied = copiedId === adapter.id;

        return (
          <article className={styles.adapterCard} key={adapter.id}>
            <div>
              <div className={styles.adapterHead}>
                <div className={styles.adapterTitleWrap}>
                  <span className={styles.providerLogoBox}>
                    <ProviderIcon provider={adapter.id} size={18} />
                  </span>
                  <div>
                    <h3 className={styles.adapterName}>{adapter.label}</h3>
                    <div className={styles.adapterSlug}>adapter: {adapter.id}</div>
                  </div>
                </div>

                <div className={styles.adapterBadgeGroup}>
                  <span className={styles.protocolPill}>{adapter.protocol}</span>
                </div>
              </div>

              <div className={styles.adapterStatusLine} style={{ marginTop: 12 }}>
                <span>
                  {adapter.configured ? `Reachable · ${host}` : `Fallback ready · ${host}`}
                </span>
                <span
                  className={styles.accountsPill}
                  data-active={accountCount > 0 ? "true" : undefined}
                >
                  {accountCount} {accountCount === 1 ? "account" : "accounts"}
                </span>
              </div>

              <pre className={styles.envPreview} style={{ marginTop: 10 }}>
                {`${adapter.envPrefix}_BASE_URL=${adapter.baseUrl || "https://api.cortexgate.ai/v1"}\n${adapter.envPrefix}_API_KEY=<pool_secret>`}
              </pre>
            </div>

            <button
              type="button"
              className={styles.copyEnvBtn}
              onClick={() => handleCopyEnv(adapter)}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>{isCopied ? "Copied .env template" : "Copy .env template"}</span>
            </button>
          </article>
        );
      })}
    </div>
  );
}
