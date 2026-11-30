import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession, type Session } from "@/lib/auth";

const ADMIN_PREFIXES = ["/admin", "/providers", "/publisher"] as const;

function isAdminRoute(pathname: string): boolean {
  return ADMIN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/* The console is login-gated; the gateway route is not matched and keeps authenticating by API key. */
export function proxy(request: NextRequest) {
  let session: Session | null = null;
  try {
    session = readSession(request.cookies.get(SESSION_COOKIE)?.value);
  } catch {
    session = null; // no session secret configured: the console stays closed
  }
  if (!session) {
    const url = new URL("/auth", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  if (isAdminRoute(request.nextUrl.pathname) && session.role !== "admin") {
    const url = new URL("/dashboard", request.url);
    url.searchParams.set("denied", "admin");
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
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
