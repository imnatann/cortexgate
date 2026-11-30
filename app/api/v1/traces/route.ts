import { eq } from "drizzle-orm";
import { SESSION_COOKIE, readSession } from "@/lib/auth";
import { getCurrentSession, type AuthenticatedSession } from "@/lib/auth-guard";
import { verifyKey } from "@/lib/db/keys";
import { getDb, queryTracesCursor } from "@/lib/db/queries";
import { consoleUsers } from "@/lib/db/schema";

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

async function resolveSessionFromRequest(
  request: Request,
): Promise<{ session: AuthenticatedSession } | { suspended: true } | null> {
  const current = await getCurrentSession();
  if (current) {
    return { session: current };
  }

  const rawToken = extractCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (!rawToken) return null;

  let parsed: ReturnType<typeof readSession> = null;
  try {
    parsed = readSession(rawToken);
  } catch {
    parsed = null;
  }
  if (!parsed) return null;

  const db = getDb();
  if (!db) {
    return { session: { ...parsed, status: "active" } };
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

  if (!user) return null;
  if (user.status === "suspended") return { suspended: true };

  return {
    session: {
      userId: user.id,
      email: user.email,
      role: user.role === "admin" ? "admin" : "user",
      status: "active",
    },
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  let scopedUserId: string | undefined;

  const sessionResult = await resolveSessionFromRequest(request);
  if (sessionResult && "suspended" in sessionResult) {
    return Response.json(
      { error: { type: "permission_error", message: "Account suspended." } },
      { status: 403 },
    );
  }

  if (sessionResult) {
    const { session } = sessionResult;
    if (session.role === "admin") {
      const requestedUserId = url.searchParams.get("userId")?.trim();
      scopedUserId = requestedUserId || undefined;
    } else {
      scopedUserId = session.userId;
    }
  } else {
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    const apiKey = token.length >= 10 ? await verifyKey(token) : null;
    if (!apiKey) {
      return Response.json(
        { error: { type: "authentication_error", message: "Console session or Bearer API key required." } },
        { status: 401 },
      );
    }
    scopedUserId = apiKey.userId ?? undefined;
  }

  const limit = Number(url.searchParams.get("limit") ?? 50);
  const cursorRecordedAt = url.searchParams.get("cursorRecordedAt");
  const cursorId = url.searchParams.get("cursorId");
  const status = url.searchParams.get("status") ?? undefined;
  const pop = url.searchParams.get("pop") ?? undefined;
  const modelId = url.searchParams.get("modelId") ?? undefined;

  const page = await queryTracesCursor({
    limit: Number.isFinite(limit) ? limit : 50,
    cursor: cursorRecordedAt && cursorId ? { recordedAt: cursorRecordedAt, id: cursorId } : null,
    status,
    pop,
    modelId,
    userId: scopedUserId,
  });

  return Response.json(
    {
      object: "list",
      data: page.items,
      next_cursor: page.nextCursor,
    },
    {
      status: 200,
      headers: {
        "cache-control": "private, no-store",
      },
    },
  );
}
