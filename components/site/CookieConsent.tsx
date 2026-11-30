"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CONSENT_COOKIE,
  parseConsentCookie,
  readBrowserCookie,
  saveCookieConsent,
} from "@/lib/cookies";
import { useToast } from "@/components/ui/ToastProvider";
import styles from "./CookieConsent.module.css";

export const OPEN_COOKIE_SETTINGS_EVENT = "cg:open-cookie-settings";

export function openCookieSettings() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
}

export default function CookieConsent() {
  const { pushToast } = useToast();
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [preferences, setPreferences] = useState(true);

  useEffect(() => {
    const existing = parseConsentCookie(readBrowserCookie(CONSENT_COOKIE));
    if (existing === null) {
      setVisible(true);
      setPreferences(true);
    } else {
      setPreferences(existing.preferences);
    }

    function handleOpen() {
      const current = parseConsentCookie(readBrowserCookie(CONSENT_COOKIE));
      setPreferences(current ? current.preferences : true);
      setExpanded(true);
      setVisible(true);
    }

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-cookie-open", visible);
    return () => {
      document.documentElement.removeAttribute("data-cookie-open");
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (parseConsentCookie(readBrowserCookie(CONSENT_COOKIE)) !== null) {
          setExpanded(false);
          setVisible(false);
        } else if (expanded) {
          setExpanded(false);
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [visible, expanded]);

  if (!visible) return null;

  function applyChoice(allowPreferences: boolean, message: string) {
    saveCookieConsent(allowPreferences);
    setPreferences(allowPreferences);
    setExpanded(false);
    setVisible(false);
    pushToast(message, "success");
  }

  return (
    <aside
      className={styles.banner}
      role="dialog"
      aria-modal="false"
      aria-labelledby="cg-cookie-title"
      aria-describedby="cg-cookie-desc"
    >
      <div className={styles.inner}>
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Cookies &amp; privacy</p>
            <h2 id="cg-cookie-title" className={styles.title}>
              First-party cookies only. Zero third-party trackers.
            </h2>
          </div>
          <Link href="/privacy#cookies" className={styles.policyLink}>
            Cookie policy
          </Link>
        </div>

        <p id="cg-cookie-desc" className={styles.copy}>
          We use one essential session cookie for console authentication and optional preference
          cookies to remember your theme, navigation layout, and chart timeframe.
        </p>

        {expanded ? (
          <div className={styles.details}>
            <div className={styles.category}>
              <div>
                <p className={styles.catTitle}>Essential authentication</p>
                <p className={styles.catDesc}>
                  Signed HTTP-only session cookie (<code>cg_session</code>) required for console
                  login and CSRF protection.
                </p>
              </div>
              <span className={styles.lockedBadge}>Always on</span>
            </div>

            <label className={styles.categoryToggle}>
              <div>
                <p className={styles.catTitle}>UI &amp; console preferences</p>
                <p className={styles.catDesc}>
                  First-party cookies for color theme (<code>cortexgate_theme</code>), sidebar rail (
                  <code>cg_sidebar</code>), and timeframe (<code>cg_range</code>).
                </p>
              </div>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={preferences}
                onChange={(event) => setPreferences(event.currentTarget.checked)}
              />
            </label>
          </div>
        ) : null}

        <div className={styles.actions}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
          >
            {expanded ? "Hide details" : "Customize"}
          </button>
          <div className={styles.primaryGroup}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => applyChoice(false, "Saved: essential cookies only.")}
            >
              Essential only
            </button>
            <button
              type="button"
              className="btn btn-solid btn-sm"
              onClick={() =>
                applyChoice(
                  expanded ? preferences : true,
                  expanded && !preferences
                    ? "Saved: essential cookies only."
                    : "Cookie preferences accepted.",
                )
              }
            >
              {expanded ? "Save preferences" : "Accept all"}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
