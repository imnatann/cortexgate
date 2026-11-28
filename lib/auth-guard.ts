import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession, type Session } from "@/lib/auth";

/** Throws when there is no valid session: every write action calls this first. */
export async function requireSession(): Promise<Session> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  if (!session) throw new Error("Sign in required.");
  return session;
}
