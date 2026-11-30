import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession, type Session } from "@/lib/auth";
import { getRuntimeEnv, verifyStagingBasicAuthHeader } from "@/lib/env";

const CONSOLE_PREFIXES = [
  "/dashboard",
  "/models",
  "/playground",
  "/combos",
  "/keys",
  "/logs",
  "/wallet",
  "/tickets",
  "/admin",
  "/publisher",
  "/providers",
] as const;

const ADMIN_PREFIXES = ["/admin", "/providers", "/publisher"] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function applyEnvironmentHeaders(response: NextResponse, env: string): NextResponse {
  response.headers.set("x-cortexgate-env", env);
  if (env === "staging") {
    response.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  }
  return response;
}

/* Console routes require `cg_session`; staging optionally enforces HTTP Basic Auth across pages. */
export function proxy(request: NextRequest) {
  const env = getRuntimeEnv();

  if (env === "staging") {
    const basic = verifyStagingBasicAuthHeader(request.headers.get("authorization"), env);
    if (basic.enabled && !basic.authorized) {
      return new NextResponse("Authentication required for CortexGate Staging.", {
        status: 401,
        headers: {
          "www-authenticate": 'Basic realm="CortexGate Staging", charset="UTF-8"',
          "cache-control": "no-store",
          "x-cortexgate-env": "staging",
          "x-robots-tag": "noindex, nofollow, noarchive",
        },
      });
    }
  }

  const pathname = request.nextUrl.pathname;
  if (!matchesPrefix(pathname, CONSOLE_PREFIXES)) {
    return applyEnvironmentHeaders(NextResponse.next(), env);
  }

  let session: Session | null = null;
  try {
    session = readSession(request.cookies.get(SESSION_COOKIE)?.value);
  } catch {
    session = null; // no session secret configured: the console stays closed
  }
  if (!session) {
    const url = new URL("/auth", request.url);
    url.searchParams.set("next", pathname);
    return applyEnvironmentHeaders(NextResponse.redirect(url), env);
  }

  if (matchesPrefix(pathname, ADMIN_PREFIXES) && session.role !== "admin") {
    const url = new URL("/dashboard", request.url);
    url.searchParams.set("denied", "admin");
    return applyEnvironmentHeaders(NextResponse.redirect(url), env);
  }

  return applyEnvironmentHeaders(NextResponse.next(), env);
}

export const config = {
  matcher: [
    "/",
    "/auth/:path*",
    "/docs/:path*",
    "/status/:path*",
    "/about/:path*",
    "/contact/:path*",
    "/terms/:path*",
    "/privacy/:path*",
    "/refund-policy/:path*",
    "/dashboard/:path*",
    "/models/:path*",
    "/playground/:path*",
    "/combos/:path*",
    "/keys/:path*",
    "/logs/:path*",
    "/wallet/:path*",
    "/tickets/:path*",
    "/admin/:path*",
    "/publisher/:path*",
    "/providers/:path*",
  ],
};
