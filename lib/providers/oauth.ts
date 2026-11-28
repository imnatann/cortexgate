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
  expiresIn?: unknown;
  data?: unknown;
}

/** The upstream wraps its payload in `data`; the acceptance contract is flat. */
function payloadOf(body: AuthBody): AuthBody {
  return body.data && typeof body.data === "object" ? (body.data as AuthBody) : body;
}

export async function startDeviceFlow(baseUrl: string): Promise<DeviceFlow> {
  const host = baseUrl.replace(/\/+$/, "");
  const response = await fetch(
    `${host}/v2/plugin/auth/state?platform=VSCode`,
    { method: "POST", headers: NO_AUTH_HEADERS },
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
): Promise<{ credential: string; refreshToken: string } | null> {
  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/v2/plugin/auth/token?state=${encodeURIComponent(state)}`,
    { headers: NO_AUTH_HEADERS },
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
  };
}
