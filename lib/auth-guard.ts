import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession, type Session } from "@/lib/auth";
import type { ConsoleUserStatus } from "@/lib/data";
import { getDb } from "@/lib/db/queries";
import { consoleUsers } from "@/lib/db/schema";

export interface AuthenticatedSession extends Session {
  status: ConsoleUserStatus;
}

async function resolveFreshSession(session: Session): Promise<AuthenticatedSession | null> {
  const db = getDb();
  if (!db) {
    return { ...session, status: "active" };
  }

  const [user] = await db
    .select({
      id: consoleUsers.id,
      email: consoleUsers.email,
      role: consoleUsers.role,
      status: consoleUsers.status,
    })
    .from(consoleUsers)
    .where(eq(consoleUsers.id, session.userId))
    .limit(1);

  if (!user) return null;
  return {
    userId: user.id,
    email: user.email,
    role: user.role === "admin" ? "admin" : "user",
    status: user.status === "suspended" ? "suspended" : "active",
  };
}

/**
 * Reads the current console session safely, returning null when unauthenticated,
 * suspended, or called outside a Next.js request scope.
 */
export async function getCurrentSession(): Promise<AuthenticatedSession | null> {
  let token: string | undefined;
  try {
    token = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch {
    return null;
  }
  if (!token) return null;

  let session: Session | null;
  try {
    session = readSession(token);
  } catch {
    return null;
  }
  if (!session) return null;

  const fresh = await resolveFreshSession(session);
  if (!fresh || fresh.status === "suspended") return null;
  return fresh;
}

/** Throws when there is no valid active session: every write action calls this first. */
export async function requireSession(): Promise<AuthenticatedSession> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  if (!session) throw new Error("Sign in required.");

  const fresh = await resolveFreshSession(session);
  if (!fresh) throw new Error("Sign in required.");
  if (fresh.status === "suspended") throw new Error("Account suspended.");
  return fresh;
}

/** Throws unless the current active session holds the admin role. */
export async function requireAdmin(): Promise<AuthenticatedSession> {
  const session = await requireSession();
  if (session.role !== "admin") {
    throw new Error("Admin access required.");
  }
  return session;
}
