"use server";

import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  hashPasswordAsync,
  sessionCookieOptions,
  signSession,
  validateCredentials,
  verifyPasswordAsync,
  type FieldErrors,
  type SessionRole,
} from "@/lib/auth";
import { starterGrantUsd } from "@/lib/data";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getDb, invalidateConsoleCache } from "@/lib/db/queries";
import { consoleUsers, ledgerEntries } from "@/lib/db/schema";
import { pgError } from "@/lib/db/errors";

function db() {
  const client = getDb();
  if (!client) throw new Error("DATABASE_URL is not set");
  return client;
}

const today = () => new Date().toISOString().slice(0, 10);
const stampNow = () => new Date().toISOString().slice(0, 16).replace("T", " ");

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

async function startSession(userId: string, email: string, role: SessionRole): Promise<void> {
  (await cookies()).set(
    SESSION_COOKIE,
    signSession({ userId, email, role }),
    sessionCookieOptions(await cookieSecure()),
  );
}

async function clientIpKey(): Promise<string> {
  const incoming = await headers();
  const forwarded = (incoming.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  const realIp = incoming.get("x-real-ip")?.trim();
  return forwarded || realIp || "local";
}

export async function signIn(
  _previous: FieldErrors | null,
  formData: FormData,
): Promise<FieldErrors | null> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  const ip = await clientIpKey();
  const limit = await consumeRateLimit(db(), `auth:signin:${ip}`, 10, 10 / 300);
  if (!limit.allowed) {
    return {
      email: `Too many sign-in attempts. Wait ${limit.retryAfterSec}s and try again.`,
    };
  }

  const errors = validateCredentials(email, password);
  if (errors.email || errors.password) return errors;

  const [user] = await db()
    .select({
      id: consoleUsers.id,
      email: consoleUsers.email,
      passwordHash: consoleUsers.passwordHash,
      role: consoleUsers.role,
      status: consoleUsers.status,
    })
    .from(consoleUsers)
    .where(eq(consoleUsers.email, email))
    .limit(1);

  // Same message for an unknown address and a wrong password: the form never confirms an account.
  if (!user || !(await verifyPasswordAsync(password, user.passwordHash))) {
    return { email: "No account matches that email and password." };
  }
  if (user.status === "suspended") {
    return { email: "This workspace account has been suspended. Contact support." };
  }

  await db()
    .update(consoleUsers)
    .set({ lastLoginAt: today() })
    .where(eq(consoleUsers.id, user.id));
  const role: SessionRole = user.role === "admin" ? "admin" : "user";
  await startSession(user.id, user.email, role);
  redirect(safeNext(next));
}

export async function signUp(
  _previous: FieldErrors | null,
  formData: FormData,
): Promise<FieldErrors | null> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const next = String(formData.get("next") ?? "");

  const ip = await clientIpKey();
  const limit = await consumeRateLimit(db(), `auth:signup:${ip}`, 6, 6 / 600);
  if (!limit.allowed) {
    return {
      email: `Too many sign-up attempts. Wait ${limit.retryAfterSec}s and try again.`,
    };
  }

  const errors = validateCredentials(email, password);
  if (errors.email || errors.password) return errors;

  const now = today();
  const stamp = stampNow();
  const id = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const passwordHash = await hashPasswordAsync(password);
  const starterMicros = Math.round(starterGrantUsd * 1_000_000);

  try {
    await db().transaction(async (tx) => {
      await tx.insert(consoleUsers).values({
        id,
        email,
        name,
        role: "user",
        status: "active",
        passwordHash,
        createdAt: now,
        lastLoginAt: now,
      });
      await tx.insert(ledgerEntries).values({
        id: `led_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
        userId: id,
        date: stamp,
        type: "STARTER CREDIT",
        rail: "GRANT",
        reference: "grant_signup",
        txHash: `grant_${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`,
        tokens: 0,
        amountMicros: starterMicros,
        balanceAfterMicros: starterMicros,
      });
    });
  } catch (error) {
    const pg = pgError(error);
    if (pg.code === "23505" && pg.constraint === "console_users_email_idx") {
      return { email: "That email already has an account. Sign in instead." };
    }
    throw error;
  }

  invalidateConsoleCache();
  await startSession(id, email, "user");
  redirect(safeNext(next));
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/auth");
}
