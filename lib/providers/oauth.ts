// CodeBuddy-specific browser sign-in: other providers need their own flow.
const NO_AUTH_HEADERS = {
  Accept: "application/json",
  "X-No-Authorization": "true",
  "X-No-User-Id": "true",
  "X-No-Enterprise-Id": "true",
  "X-No-Department-Info": "true",
};

// How long the operator has to finish the browser step before the state expires.
const STATE_TTL_MS = 10 * 60 * 1000;

export interface DeviceFlow {
  state: string;
  authUrl: string;
  expiresAt: number;
}

interface AuthBody {
  state?: unknown;
  authUrl?: unknown;
  accessToken?: unknown;
  refreshToken?: unknown;
  expiresAt?: unknown;
  expiresIn?: unknown;
  data?: unknown;
}

/** The upstream wraps its payload in `data`; the acceptance contract is flat. */
function payloadOf(body: AuthBody): AuthBody {
  return body.data && typeof body.data === "object" ? (body.data as AuthBody) : body;
}

/** Epoch ms from `expiresAt` (s or ms) or `expiresIn` (s); null when the body carries neither. */
export function expiryFrom(body: unknown, now: number = Date.now()): number | null {
  const payload = payloadOf((body ?? {}) as AuthBody);
  const { expiresAt, expiresIn } = payload;
  if (typeof expiresAt === "number" && Number.isFinite(expiresAt)) {
    // Seconds and milliseconds are both in the wild and differ by orders of magnitude.
    return Math.round(expiresAt < 1e11 ? expiresAt * 1000 : expiresAt);
  }
  if (typeof expiresIn === "number" && Number.isFinite(expiresIn)) {
    return now + Math.round(expiresIn * 1000);
  }
  return null;
}

const OAUTH_TIMEOUT_MS = 8_000;

export async function startDeviceFlow(baseUrl: string): Promise<DeviceFlow> {
  const host = baseUrl.replace(/\/+$/, "");
  const response = await fetch(
    `${host}/v2/plugin/auth/state?platform=VSCode`,
    { method: "POST", headers: NO_AUTH_HEADERS, signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS) },
  );
  if (!response.ok) {
    throw new Error(
      `CodeBuddy sign-in could not start: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const payload = payloadOf((await response.json()) as AuthBody);
  if (typeof payload.state !== "string" || payload.state === "") {
    throw new Error("CodeBuddy sign-in returned no state.");
  }

  const authUrl =
    typeof payload.authUrl === "string" && payload.authUrl !== ""
      ? payload.authUrl
      : `${host}/login?platform=VSCode&state=${encodeURIComponent(payload.state)}`;
  const ttl =
    typeof payload.expiresIn === "number" && payload.expiresIn > 0
      ? payload.expiresIn * 1000
      : STATE_TTL_MS;

  return { state: payload.state, authUrl, expiresAt: Date.now() + ttl };
}

export async function pollDeviceFlow(
  baseUrl: string,
  state: string,
): Promise<{ credential: string; refreshToken: string; expiresAt: number | null } | null> {
  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/v2/plugin/auth/token?state=${encodeURIComponent(state)}`,
    { headers: NO_AUTH_HEADERS, signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS) },
  );
  if (!response.ok) return null;

  const payload = payloadOf((await response.json()) as AuthBody);
  if (typeof payload.accessToken !== "string" || payload.accessToken === "") {
    return null;
  }

  return {
    credential: payload.accessToken,
    refreshToken:
      typeof payload.refreshToken === "string" ? payload.refreshToken : "",
    expiresAt: expiryFrom(payload),
  };
}

/**
 * Trades a refresh token for a fresh access token. Called from the request path, so it throws
 * rather than returning a sentinel: the caller decides what an unrefreshable account means.
 */
export async function refreshAccessToken(
  baseUrl: string,
  refreshToken: string,
): Promise<{ credential: string; refreshToken: string; expiresAt: number | null }> {
  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/v2/plugin/auth/token/refresh`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "X-Refresh-Token": refreshToken,
      "X-Auth-Refresh-Source": "plugin",
    },
    signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`CodeBuddy token refresh failed: HTTP ${response.status}`);
  }

  const payload = payloadOf((await response.json()) as AuthBody);
  if (typeof payload.accessToken !== "string" || payload.accessToken === "") {
    throw new Error("CodeBuddy token refresh returned no access token.");
  }

  return {
    credential: payload.accessToken,
    // The upstream may rotate the refresh token; keeping the old one would break the next refresh.
    refreshToken:
      typeof payload.refreshToken === "string" ? payload.refreshToken : refreshToken,
    expiresAt: expiryFrom(payload),
  };
}
