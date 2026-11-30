export const CONSENT_COOKIE = "cg_consent";
export const THEME_COOKIE = "cortexgate_theme";
export const SIDEBAR_COOKIE = "cg_sidebar";
export const RANGE_COOKIE = "cg_range";

export interface CookieConsentState {
  essential: true;
  preferences: boolean;
  updatedAt: string;
}

const ONE_YEAR_SEC = 60 * 60 * 24 * 365;

export function parseConsentCookie(raw: string | undefined | null): CookieConsentState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as {
      essential?: unknown;
      preferences?: unknown;
      updatedAt?: unknown;
    };
    if (typeof parsed.preferences !== "boolean") return null;
    return {
      essential: true,
      preferences: parsed.preferences,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function serializeConsentCookie(preferences: boolean, now = new Date()): string {
  const payload: CookieConsentState = {
    essential: true,
    preferences,
    updatedAt: now.toISOString(),
  };
  return encodeURIComponent(JSON.stringify(payload));
}

export function readBrowserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const entries = document.cookie ? document.cookie.split(";") : [];
  for (const raw of entries) {
    const entry = raw.trim();
    if (entry.startsWith(prefix)) {
      return entry.slice(prefix.length);
    }
  }
  return null;
}

export function writeBrowserCookie(
  name: string,
  value: string,
  maxAgeSeconds = ONE_YEAR_SEC,
): void {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

export function deleteBrowserCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function allowsPreferenceCookies(): boolean {
  const consent = parseConsentCookie(readBrowserCookie(CONSENT_COOKIE));
  return consent === null ? true : consent.preferences;
}

export function saveCookieConsent(preferences: boolean): CookieConsentState {
  const now = new Date();
  const encoded = serializeConsentCookie(preferences, now);
  writeBrowserCookie(CONSENT_COOKIE, encoded);
  if (!preferences) {
    deleteBrowserCookie(THEME_COOKIE);
    deleteBrowserCookie(SIDEBAR_COOKIE);
    deleteBrowserCookie(RANGE_COOKIE);
  }
  return {
    essential: true,
    preferences,
    updatedAt: now.toISOString(),
  };
}
