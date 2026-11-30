"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { announcementFromWire, type AnnouncementWire } from "@/lib/announcements";
import type { Announcement, AnnouncementTone } from "@/lib/data";
import { classNames } from "@/lib/format";
import s from "./AnnouncementBanner.module.css";

const DISMISSED_KEY = "cg_announcements_dismissed";
const DISMISSED_CAP = 50;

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
    const controller = new AbortController();
    fetch("/api/v1/announcements", {
      signal: controller.signal,
      cache: "no-store",
      headers: { accept: "application/json" },
    })
      .then((response) => (response.ok ? response.json() : { data: [] }))
      .then((payload: { data?: AnnouncementWire[] }) => {
        setItems(Array.isArray(payload.data) ? payload.data.map(announcementFromWire) : []);
      })
      .catch(() => {
        /* the bar is optional chrome; a failed fetch renders nothing */
      });
    return () => controller.abort();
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
