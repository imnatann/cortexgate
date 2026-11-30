import type { Announcement, AnnouncementTone } from "@/lib/data";

/**
 * The public wire shape. It is snake_case like every other v1 object, so the browser maps it back
 * instead of trusting a camelCase cast that silently yields `undefined` fields.
 */
export interface AnnouncementWire {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  href: string | null;
  link_label: string | null;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at?: string;
}

export function announcementFromWire(wire: AnnouncementWire): Announcement {
  return {
    id: wire.id,
    title: wire.title,
    body: wire.body,
    tone: ANNOUNCEMENT_TONES.includes(wire.tone) ? wire.tone : "info",
    href: wire.href,
    linkLabel: wire.link_label,
    priority: wire.priority,
    active: true,
    startsAt: wire.starts_at,
    endsAt: wire.ends_at,
    createdAt: wire.created_at ?? wire.starts_at ?? new Date(0).toISOString(),
    updatedAt: wire.created_at ?? wire.starts_at ?? new Date(0).toISOString(),
  };
}

export function announcementToWire(announcement: Announcement): AnnouncementWire {
  return {
    id: announcement.id,
    title: announcement.title,
    body: announcement.body,
    tone: announcement.tone,
    href: announcement.href,
    link_label: announcement.linkLabel,
    priority: announcement.priority,
    starts_at: announcement.startsAt,
    ends_at: announcement.endsAt,
    created_at: announcement.createdAt,
  };
}

export const ANNOUNCEMENT_TONES: AnnouncementTone[] = ["info", "success", "warn", "danger"];
export const ANNOUNCEMENT_LIMITS = {
  title: 120,
  body: 280,
  linkLabel: 40,
  href: 200,
} as const;

/** Same-origin absolute path only: no protocol, no scheme-relative `//host`, no javascript:. */
export function isSafeAnnouncementHref(href: string): boolean {
  return /^\/(?!\/)[A-Za-z0-9\-._~/?#[\]@!$&'()*+,;=%]*$/.test(href) && href.length <= ANNOUNCEMENT_LIMITS.href;
}

export function isAnnouncementLive(announcement: Announcement, now: Date = new Date()): boolean {
  if (!announcement.active) return false;
  const at = now.getTime();
  if (announcement.startsAt && Date.parse(announcement.startsAt) > at) return false;
  if (announcement.endsAt && Date.parse(announcement.endsAt) <= at) return false;
  return true;
}

/** Live announcements, highest priority first, newest breaking ties. */
export function selectLiveAnnouncements(
  announcements: Announcement[],
  now: Date = new Date(),
): Announcement[] {
  return announcements
    .filter((announcement) => isAnnouncementLive(announcement, now))
    .sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}

export interface AnnouncementInput {
  title: string;
  body: string;
  tone: AnnouncementTone;
  href: string | null;
  linkLabel: string | null;
  priority: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export type AnnouncementValidation =
  | { ok: true; value: AnnouncementInput }
  | { ok: false; errors: string[] };

function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isoOrNull(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

/**
 * Server-side validation for the admin form. Every field is re-derived here; the caller never
 * trusts the submitted strings beyond their length.
 */
export function validateAnnouncement(raw: {
  title: string;
  body: string;
  tone: string;
  href: string;
  linkLabel: string;
  priority: string | number;
  active: boolean;
  startsAt: string;
  endsAt: string;
}): AnnouncementValidation {
  const errors: string[] = [];
  const title = raw.title.trim();
  const body = raw.body.trim();
  const tone = raw.tone.trim() as AnnouncementTone;
  const href = trimmedOrNull(raw.href);
  const linkLabel = trimmedOrNull(raw.linkLabel);
  const priority = typeof raw.priority === "number" ? raw.priority : Number(raw.priority);

  if (title.length === 0 || title.length > ANNOUNCEMENT_LIMITS.title) {
    errors.push(`Title must be 1-${ANNOUNCEMENT_LIMITS.title} characters.`);
  }
  if (body.length === 0 || body.length > ANNOUNCEMENT_LIMITS.body) {
    errors.push(`Body must be 1-${ANNOUNCEMENT_LIMITS.body} characters.`);
  }
  if (!ANNOUNCEMENT_TONES.includes(tone)) {
    errors.push("Tone must be info, success, warn or danger.");
  }
  if (href !== null && !isSafeAnnouncementHref(href)) {
    errors.push("Link must be a same-origin path such as /docs.");
  }
  if (href === null && linkLabel !== null) {
    errors.push("A link label needs a link.");
  }
  if (linkLabel !== null && linkLabel.length > ANNOUNCEMENT_LIMITS.linkLabel) {
    errors.push(`Link label must be at most ${ANNOUNCEMENT_LIMITS.linkLabel} characters.`);
  }
  if (!Number.isFinite(priority) || !Number.isInteger(priority) || priority < -100 || priority > 100) {
    errors.push("Priority must be a whole number between -100 and 100.");
  }

  const startsAtRaw = raw.startsAt.trim();
  const endsAtRaw = raw.endsAt.trim();
  const startsAt = isoOrNull(startsAtRaw);
  const endsAt = isoOrNull(endsAtRaw);
  if (startsAtRaw.length > 0 && startsAt === null) errors.push("Start time is not a valid date.");
  if (endsAtRaw.length > 0 && endsAt === null) errors.push("End time is not a valid date.");
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    errors.push("End time must be after the start time.");
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      body,
      tone,
      href,
      linkLabel: href === null ? null : linkLabel,
      priority,
      active: raw.active,
      startsAt,
      endsAt,
    },
  };
}
