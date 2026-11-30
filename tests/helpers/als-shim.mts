import { AsyncLocalStorage } from "node:async_hooks";
import { SESSION_COOKIE, signSession, type SessionRole } from "../../lib/auth.ts";

// Must execute before any `next/cache` or `next/headers` module evaluates so Next's
// workAsyncStorage / workUnitAsyncStorage bind to Node's real AsyncLocalStorage.
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;

export async function withRequestCookies<T>(
  cookieHeader: string,
  fn: () => Promise<T>,
): Promise<T> {
  const { workAsyncStorage } = await import(
    "next/dist/server/app-render/work-async-storage.external.js"
  );
  const { workUnitAsyncStorage } = await import(
    "next/dist/server/app-render/work-unit-async-storage.external.js"
  );
  const { RequestCookies } = await import(
    "next/dist/server/web/spec-extension/cookies.js"
  );
  const { RequestCookiesAdapter } = await import(
    "next/dist/server/web/spec-extension/adapters/request-cookies.js"
  );

  const jar = RequestCookiesAdapter.seal(
    new RequestCookies(new Headers(cookieHeader ? { cookie: cookieHeader } : {})),
  );

  return workAsyncStorage.run({ route: "/test" } as never, () =>
    workUnitAsyncStorage.run(
      {
        type: "request",
        phase: "action",
        cookies: jar,
        mutableCookies: jar,
        userspaceMutableCookies: jar,
        implicitTags: { tags: [], exp: 0 },
      } as never,
      fn,
    ),
  );
}

export async function withSessionCookie<T>(
  session: { userId: string; email: string; role: SessionRole },
  fn: () => Promise<T>,
): Promise<T> {
  const token = signSession(session);
  return withRequestCookies(`${SESSION_COOKIE}=${encodeURIComponent(token)}`, fn);
}
