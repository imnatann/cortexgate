"use server";

import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  hashPassword,
  sessionCookieOptions,
  signSession,
  validateCredentials,
  verifyPassword,
  type FieldErrors,
} from "@/lib/auth";
import { getDb } from "@/lib/db/queries";
import { consoleUsers } from "@/lib/db/schema";

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Guards an open redirect: only a same-origin absolute path is honoured. */
function safeNext(value: string | null): string {
  return /^\/(?!\/)/.test(value ?? "") ? (value as string) : "/dashboard";
}

/**
 * A Secure cookie is dropped over plain http, which is how a local `npm start` is reached, so the
 * flag follows the scheme and host of the request instead of NODE_ENV.
 */
async function cookieSecure(): Promise<boolean> {
  const incoming = await headers();
  const proto = (incoming.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  const host = (incoming.get("host") ?? "").split(":")[0];
  const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  return proto === "https" && !local;
}

async function startSession(userId: string, email: string): Promise<void> {
  (await cookies()).set(
    SESSION_COOKIE,
    signSession({ userId, email }),
    sessionCookieOptions(await cookieSecure()),
  );
}

export async function signIn(
  _previous: FieldErrors | null,
  formData: FormData,
): Promise<FieldErrors | null> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  const errors = validateCredentials(email, password);
  if (errors.email || errors.password) return errors;

  const [user] = await db()
    .select({ id: consoleUsers.id, email: consoleUsers.email, passwordHash: consoleUsers.passwordHash })
    .from(consoleUsers)
    .where(eq(consoleUsers.email, email))
    .limit(1);

  // Same message for an unknown address and a wrong password: the form never confirms an account.
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { email: "No account matches that email and password." };
  }

  await db()
    .update(consoleUsers)
    .set({ lastLoginAt: today() })
    .where(eq(consoleUsers.id, user.id));
  await startSession(user.id, user.email);
  redirect(safeNext(next));
}

export async function signUp(
  _previous: FieldErrors | null,
  formData: FormData,
): Promise<FieldErrors | null> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  const errors = validateCredentials(email, password);
  if (errors.email || errors.password) return errors;

  const now = today();
  const id = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  try {
    await db().insert(consoleUsers).values({
      id,
      email,
      passwordHash: hashPassword(password),
      createdAt: now,
      lastLoginAt: now,
    });
  } catch (error) {
    const pg = error as { code?: string; constraint?: string };
    if (pg.code === "23505" && pg.constraint === "console_users_email_idx") {
      return { email: "That email already has an account. Sign in instead." };
    }
    throw error;
  }

  await startSession(id, email);
  redirect(safeNext(next));
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/auth");
}
