import { eq } from "drizzle-orm";
import { SESSION_COOKIE, readSession } from "@/lib/auth";
import { getCurrentSession, type AuthenticatedSession } from "@/lib/auth-guard";
import { getDb } from "@/lib/db/queries";
import { consoleUsers } from "@/lib/db/schema";
import { collectServerHealth } from "@/lib/server-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const prefix = `${name}=`;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return undefined;
}

async function resolveMetricsCaller(request: Request): Promise<
  | { ok: true; session: AuthenticatedSession }
  | { ok: false; status: 401 | 403; message: string }
> {
  // Primary path inside Next.js request scope: reads cg_session cookie and verifies user + status in DB.
  const current = await getCurrentSession();
  if (current) {
    if (current.role !== "admin") {
      return { ok: false, status: 403, message: "Admin access required." };
    }
    return { ok: true, session: current };
  }

  // Also inspect Request Cookie header directly so both suspended-user 403s and direct handler tests resolve accurately.
  const rawToken = extractCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (!rawToken) {
    return { ok: false, status: 401, message: "Authentication required." };
  }

  let parsed: ReturnType<typeof readSession> = null;
  try {
    parsed = readSession(rawToken);
  } catch {
    parsed = null;
  }
  if (!parsed) {
    return { ok: false, status: 401, message: "Invalid or expired session." };
  }

  const db = getDb();
  if (!db) {
    const fallback: AuthenticatedSession = { ...parsed, status: "active" };
    if (fallback.role !== "admin") {
      return { ok: false, status: 403, message: "Admin access required." };
    }
    return { ok: true, session: fallback };
  }

  const [user] = await db
    .select({
      id: consoleUsers.id,
      email: consoleUsers.email,
      role: consoleUsers.role,
      status: consoleUsers.status,
    })
    .from(consoleUsers)
    .where(eq(consoleUsers.id, parsed.userId))
    .limit(1);

  if (!user) {
    return { ok: false, status: 401, message: "Authentication required." };
  }
  if (user.status === "suspended") {
    return { ok: false, status: 403, message: "Account suspended." };
  }
  if (user.role !== "admin") {
    return { ok: false, status: 403, message: "Admin access required." };
  }

  return {
    ok: true,
    session: {
      userId: user.id,
      email: user.email,
      role: "admin",
      status: "active",
    },
  };
}

export async function GET(request: Request) {
  const auth = await resolveMetricsCaller(request);
  if (!auth.ok) {
    return Response.json(
      {
        error: {
          type: auth.status === 401 ? "authentication_error" : "permission_error",
          message: auth.message,
        },
      },
      {
        status: auth.status,
        headers: { "cache-control": "no-store" },
      },
    );
  }

  const snapshot = await collectServerHealth();
  return Response.json(snapshot, {
    status: 200,
    headers: {
      "cache-control": "no-store",
    },
  });
}
