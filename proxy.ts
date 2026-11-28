import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/lib/auth";

/* The console is login-gated; the gateway route is not matched and keeps authenticating by API key. */
export function proxy(request: NextRequest) {
  let signedIn = false;
  try {
    signedIn = readSession(request.cookies.get(SESSION_COOKIE)?.value) !== null;
  } catch {
    signedIn = false; // no session secret configured: the console stays closed
  }
  if (signedIn) return NextResponse.next();

  const url = new URL("/auth", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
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
    "/publisher/:path*",
    "/providers/:path*",
  ],
};
