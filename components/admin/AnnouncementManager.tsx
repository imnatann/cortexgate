"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteAnnouncement, saveAnnouncement, setAnnouncementActive } from "@/app/admin/actions";
import InlineNotice from "@/components/ui/InlineNotice";
import SelectMenu from "@/components/ui/SelectMenu";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import { isAnnouncementLive, ANNOUNCEMENT_LIMITS } from "@/lib/announcements";
import type { Announcement, AnnouncementTone } from "@/lib/data";
import s from "../../app/admin/admin.module.css";

interface AnnouncementManagerProps {
  announcements: Announcement[];
}

interface Draft {
  id: string | null;
  title: string;
  body: string;
  tone: AnnouncementTone;
  href: string;
  linkLabel: string;
  priority: string;
  active: boolean;
  startsAt: string;
  endsAt: string;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  title: "",
  body: "",
  tone: "info",
  href: "",
  linkLabel: "",
  priority: "0",
  active: true,
  startsAt: "",
  endsAt: "",
};

const TONE_OPTIONS = [
  { value: "info", label: "Info (blue)", hint: "status-info" },
  { value: "success", label: "Success (green)", hint: "status-ok" },
  { value: "warn", label: "Warning (amber)", hint: "status-warn" },
  { value: "danger", label: "Critical (crimson)", hint: "status-err" },
];

/** `datetime-local` renders and reads local time; the server stores UTC. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoFromLocal(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

/** Operators type local times, so the table echoes local times back, not raw UTC. */
function formatWindow(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function draftFrom(announcement: Announcement): Draft {
  return {
    id: announcement.id,
    title: announcement.title,
    body: announcement.body,
    tone: announcement.tone,
    href: announcement.href ?? "",
    linkLabel: announcement.linkLabel ?? "",
    priority: String(announcement.priority),
    active: announcement.active,
    startsAt: toLocalInput(announcement.startsAt),
    endsAt: toLocalInput(announcement.endsAt),
  };
}

function statusOf(announcement: Announcement, now: Date): { label: string; tone: StatusTone } {
  if (!announcement.active) return { label: "DRAFT", tone: "neutral" };
  if (isAnnouncementLive(announcement, now)) return { label: "LIVE", tone: "success" };
  if (announcement.startsAt && Date.parse(announcement.startsAt) > now.getTime()) {
    return { label: "SCHEDULED", tone: "info" };
  }
  return { label: "EXPIRED", tone: "warn" };
}

export default function AnnouncementManager({ announcements }: AnnouncementManagerProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const now = new Date();

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = () => {
    setError(null);
    setNotice(null);
    const form = new FormData();
    if (draft.id) form.set("id", draft.id);
    form.set("title", draft.title);
    form.set("body", draft.body);
    form.set("tone", draft.tone);
    form.set("href", draft.href);
    form.set("linkLabel", draft.linkLabel);
    form.set("priority", draft.priority);
    if (draft.active) form.set("active", "true");
    form.set("startsAt", toIsoFromLocal(draft.startsAt));
    form.set("endsAt", toIsoFromLocal(draft.endsAt));

    startTransition(async () => {
      const result = await saveAnnouncement(form);
      if (!result.ok) {
        setError(result.error ?? "Could not save the announcement.");
        return;
      }
      setNotice(draft.id ? "Announcement updated." : "Announcement created.");
      setDraft(EMPTY_DRAFT);
      router.refresh();
    });
  };

  const toggle = (announcement: Announcement) => {
    setError(null);
    const form = new FormData();
    form.set("id", announcement.id);
    form.set("active", announcement.active ? "false" : "true");
    startTransition(async () => {
      const result = await setAnnouncementActive(form);
      if (!result.ok) setError(result.error ?? "Could not change publication state.");
      else {
        setNotice(announcement.active ? "Announcement unpublished." : "Announcement published.");
        router.refresh();
      }
    });
  };

  const remove = (announcement: Announcement) => {
    setError(null);
    const form = new FormData();
    form.set("id", announcement.id);
    startTransition(async () => {
      const result = await deleteAnnouncement(form);
      if (!result.ok) setError(result.error ?? "Could not delete the announcement.");
      else {
        setNotice("Announcement deleted.");
        if (draft.id === announcement.id) setDraft(EMPTY_DRAFT);
        router.refresh();
      }
    });
  };

  return (
    <div className={s.stack}>
      <section className={s.card} aria-labelledby="announcement-editor-heading">
        <div className={s.cardHead}>
          <div>
            <h2 className={s.cardTitle} id="announcement-editor-heading">
              {draft.id ? "Edit announcement" : "New announcement"}
            </h2>
            <p className={s.cardNote}>
              The highest-priority live announcement renders in the site banner and at{" "}
              <code>/api/v1/announcements</code>. Visitors can dismiss one; the next live one takes
              its place.
            </p>
          </div>
          <span className={s.cardMeta}>{announcements.length} total</span>
        </div>
        <div className={s.cardBody}>
          {error ? <InlineNotice tone="warn" title={error} /> : null}
          {notice ? <InlineNotice tone="success" title={notice} /> : null}

          <div className={s.announcementGrid}>
            <div className="field">
              <label htmlFor="announcement-title">Title</label>
              <input
                id="announcement-title"
                className="input"
                type="text"
                maxLength={ANNOUNCEMENT_LIMITS.title}
                value={draft.title}
                onChange={(e) => set("title", e.currentTarget.value)}
                placeholder="Scheduled maintenance on the SGP-01 PoP"
              />
            </div>
            <div className="field">
              <label htmlFor="announcement-tone">Tone</label>
              <SelectMenu
                ariaLabel="Announcement tone"
                value={draft.tone}
                onChange={(value) => set("tone", value as AnnouncementTone)}
                options={TONE_OPTIONS}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="announcement-body">Body</label>
            <textarea
              id="announcement-body"
              className="input"
              rows={3}
              maxLength={ANNOUNCEMENT_LIMITS.body}
              value={draft.body}
              onChange={(e) => set("body", e.currentTarget.value)}
              placeholder="Requests will fail over to AMS-01 for ~10 minutes. No action required."
            />
          </div>

          <div className={s.announcementGrid}>
            <div className="field">
              <label htmlFor="announcement-href">Link path (same origin)</label>
              <input
                id="announcement-href"
                className="input mono"
                type="text"
                maxLength={ANNOUNCEMENT_LIMITS.href}
                value={draft.href}
                onChange={(e) => set("href", e.currentTarget.value)}
                placeholder="/status"
              />
            </div>
            <div className="field">
              <label htmlFor="announcement-link-label">Link label</label>
              <input
                id="announcement-link-label"
                className="input"
                type="text"
                maxLength={ANNOUNCEMENT_LIMITS.linkLabel}
                value={draft.linkLabel}
                onChange={(e) => set("linkLabel", e.currentTarget.value)}
                placeholder="Check edge status"
              />
            </div>
          </div>

          <div className={s.announcementGrid}>
            <div className="field">
              <label htmlFor="announcement-priority">Priority (-100 to 100)</label>
              <input
                id="announcement-priority"
                className="input mono"
                type="number"
                step="1"
                min={-100}
                max={100}
                value={draft.priority}
                onChange={(e) => set("priority", e.currentTarget.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="announcement-starts">Starts (optional)</label>
              <input
                id="announcement-starts"
                className="input mono"
                type="datetime-local"
                value={draft.startsAt}
                onChange={(e) => set("startsAt", e.currentTarget.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="announcement-ends">Ends (optional)</label>
              <input
                id="announcement-ends"
                className="input mono"
                type="datetime-local"
                value={draft.endsAt}
                onChange={(e) => set("endsAt", e.currentTarget.value)}
              />
            </div>
          </div>

          <label className={s.checkRow}>
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) => set("active", e.currentTarget.checked)}
            />
            Publish immediately (active)
          </label>

          <div className={s.announcementActions}>
            <button type="button" className="btn btn-solid" onClick={submit} disabled={pending}>
              {pending ? "Saving..." : draft.id ? "Save changes" : "Create announcement"}
            </button>
            {draft.id ? (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setDraft(EMPTY_DRAFT);
                  setError(null);
                  setNotice(null);
                }}
                disabled={pending}
              >
                Cancel edit
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className={s.card} aria-labelledby="announcement-list-heading">
        <div className={s.cardHead}>
          <div>
            <h2 className={s.cardTitle} id="announcement-list-heading">
              All announcements
            </h2>
            <p className={s.cardNote}>
              Drafts, scheduled and expired rows are listed here but never served by the public
              endpoint.
            </p>
          </div>
        </div>
        <div className={s.tableWrap} role="region" aria-label="All announcements" tabIndex={0}>
          <table className={`${s.table} ${s.guardrailTable}`}>
            <thead>
              <tr>
                <th scope="col">Announcement</th>
                <th scope="col">Status</th>
                <th scope="col">Priority</th>
                <th scope="col">Window</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {announcements.length === 0 ? (
                <tr>
                  <td colSpan={5}>No announcements yet.</td>
                </tr>
              ) : (
                announcements.map((announcement) => {
                  const status = statusOf(announcement, now);
                  return (
                    <tr key={announcement.id}>
                      <td>
                        <span className={s.primaryTitle}>{announcement.title}</span>
                        <span className={s.announcementSummary}>{announcement.body}</span>
                      </td>
                      <td>
                        <StatusChip tone={status.tone} label={status.label} dot />
                      </td>
                      <td className={s.monoCell}>{announcement.priority}</td>
                      <td className={s.wrapCell}>
                        {announcement.startsAt ? `from ${formatWindow(announcement.startsAt)}` : "immediate"}
                        <br />
                        {announcement.endsAt ? `until ${formatWindow(announcement.endsAt)}` : "no end"}
                      </td>
                      <td>
                        <div className={s.rowActions}>
                          <button
                            type="button"
                            className={`btn btn-outline ${s.compactBtn}`}
                            onClick={() => setDraft(draftFrom(announcement))}
                            disabled={pending}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`btn btn-outline ${s.compactBtn}`}
                            onClick={() => toggle(announcement)}
                            disabled={pending}
                          >
                            {announcement.active ? "Unpublish" : "Publish"}
                          </button>
                          <button
                            type="button"
                            className={`btn btn-outline ${s.compactBtn}`}
                            onClick={() => remove(announcement)}
                            disabled={pending}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
