"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { announcementFromWire, type AnnouncementWire } from "@/lib/announcements";
import type { Announcement, AnnouncementTone } from "@/lib/data";
import { classNames } from "@/lib/format";
import s from "./AnnouncementBanner.module.css";

const DISMISSED_KEY = "cg_announcements_dismissed";
const DISMISSED_CAP = 50;
/**
 * A newly published announcement should appear without a reload, but the feed is chrome on every
 * page: poll slowly, only while the tab is visible, and revalidate with the ETag so an unchanged
 * feed costs a bodiless 304.
 */
const POLL_INTERVAL_MS = 60_000;

const TONE_CLASS: Record<AnnouncementTone, string> = {
  info: s.info,
  success: s.success,
  warn: s.warn,
  danger: s.danger,
};

function readDismissed(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]): void {
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids.slice(-DISMISSED_CAP)));
  } catch {
    /* storage disabled: the announcement simply stays for this visit */
  }
}

/**
 * Site-wide announcement bar. Fetches the public feed after mount so every statically prerendered
 * page stays static, and keeps the server's priority order.
 */
export default function AnnouncementBanner() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const barRef = useRef<HTMLDivElement>(null);
  /** Last validators seen, so a poll that finds nothing new costs one 304. */
  const etag = useRef<string | null>(null);
  /** Last body seen, so a 200 with unchanged content does not re-render the bar. */
  const lastPayload = useRef<string | null>(null);

  // The console sidebar is position: fixed, so it has to learn where the bar ends. Measuring here
  // keeps the two in sync at every width without hardcoding a height that a wrapped title breaks.
  useEffect(() => {
    const root = document.documentElement;
    const bar = barRef.current;
    if (!bar) {
      root.style.removeProperty("--cg-announcement-h");
      return;
    }
    const publish = () => {
      root.style.setProperty("--cg-announcement-h", `${Math.round(bar.getBoundingClientRect().height)}px`);
    };
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cg-announcement-h");
    };
  }, [items, dismissed]);

  useEffect(() => {
    setDismissed(readDismissed());

    let disposed = false;
    let timer: number | null = null;
    let inFlight: AbortController | null = null;

    const load = async () => {
      // One request at a time: a slow network must not stack polls behind each other.
      if (disposed || inFlight || navigator.onLine === false) return;
      const controller = new AbortController();
      inFlight = controller;
      try {
        const response = await fetch("/api/v1/announcements", {
          signal: controller.signal,
          cache: "no-cache",
          headers: {
            accept: "application/json",
            ...(etag.current ? { "if-none-match": etag.current } : {}),
          },
        });
        if (response.status === 304) return;
        if (!response.ok) return;
        etag.current = response.headers.get("etag");
        const payload: { data?: AnnouncementWire[] } = await response.json();
        if (disposed || !Array.isArray(payload.data)) return;
        // A revalidated body can still arrive whole; skip the state write and its re-render.
        const fingerprint = JSON.stringify(payload.data);
        if (fingerprint === lastPayload.current) return;
        lastPayload.current = fingerprint;
        setItems(payload.data.map(announcementFromWire));
      } catch {
        /* offline or aborted: the last good feed stays on screen */
      } finally {
        inFlight = null;
      }
    };

    const stopPolling = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
    };

    // Measured from completion, not on a fixed interval, so a slow response never overlaps the next.
    const schedule = () => {
      stopPolling();
      if (disposed || document.visibilityState === "hidden") return;
      timer = window.setTimeout(async () => {
        await load();
        schedule();
      }, POLL_INTERVAL_MS);
    };

    const resume = () => {
      void load().then(schedule);
    };

    void load().then(schedule);

    const onVisibility = () => {
      if (document.visibilityState === "hidden") stopPolling();
      else resume();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", resume);
    window.addEventListener("offline", stopPolling);

    return () => {
      disposed = true;
      stopPolling();
      inFlight?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", stopPolling);
    };
  }, []);

  const current = items.find((item) => !dismissed.includes(item.id));
  if (!current) return null;

  const dismiss = () => {
    const next = [...dismissed, current.id].slice(-DISMISSED_CAP);
    setDismissed(next);
    writeDismissed(next);
  };

  return (
    <div
      ref={barRef}
      className={classNames(s.bar, TONE_CLASS[current.tone] ?? TONE_CLASS.info)}
      role="region"
      aria-label="Announcement"
    >
      <div className={s.inner}>
        <p className={s.text}>
          <span className={s.title}>{current.title}</span>
          <span className={s.body}>{current.body}</span>
          {current.href && current.linkLabel ? (
            <Link href={current.href} className={s.link}>
              {current.linkLabel}
            </Link>
          ) : null}
        </p>
        <button type="button" className={s.dismiss} onClick={dismiss} aria-label={`Dismiss announcement: ${current.title}`}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
