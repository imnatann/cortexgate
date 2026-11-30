import {
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

/* No `next/headers` here: proxy.ts imports this module and runs before a request context exists. */

export const SESSION_COOKIE = "cg_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type SessionRole = "admin" | "user";

export interface Session {
  userId: string;
  email: string;
  role: SessionRole;
}

export interface FieldErrors {
  email?: string;
  password?: string;
}

/** `scrypt$<saltHex>$<hashHex>`; the salt is per password, so equal passwords never share a hash. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length === 0) return false;
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Non-blocking scrypt hash for server actions so Node's event loop stays responsive under load. */
export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

/** Non-blocking scrypt verification matching `verifyPassword`'s format and timing-safe check. */
export async function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length === 0) return false;
  const actual = (await scryptAsync(
    password,
    Buffer.from(saltHex, "hex"),
    expected.length,
  )) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validateCredentials(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  const address = email.trim();

  if (!address) {
    errors.email = "Enter the email address for your workspace.";
  } else if (!EMAIL_PATTERN.test(address)) {
    errors.email = "Use a full address, like you@company.com.";
  }

  if (!password) {
    errors.password = "Enter a password of at least 8 characters.";
  } else if (password.length < 8) {
    errors.password = "Use at least 8 characters.";
  }

  return errors;
}

function sessionKey(): Buffer {
  const secret =
    process.env.CORTEXGATE_SESSION_SECRET || process.env.CORTEXGATE_SECRET || "";
  if (!secret) {
    throw new Error(
      "Set CORTEXGATE_SESSION_SECRET (or CORTEXGATE_SECRET) to enable console sign-in.",
    );
  }
  return createHash("sha256").update(secret).digest();
}

function mac(payload: string): Buffer {
  return createHmac("sha256", sessionKey()).update(`v1.${payload}`).digest();
}

/** `v1.<base64url payload>.<base64url mac>`; the payload carries the expiry, so no store is needed. */
export function signSession(
  session: Omit<Session, "role"> & { role?: SessionRole },
): string {
  const role: SessionRole = session.role === "admin" ? "admin" : "user";
  const payload = Buffer.from(
    JSON.stringify({
      u: session.userId,
      e: session.email,
      r: role,
      x: Date.now() + SESSION_TTL_MS,
    }),
  ).toString("base64url");
  return `v1.${payload}.${mac(payload).toString("base64url")}`;
}

export function readSession(token: string | undefined): Session | null {
  if (!token) return null;
  const [version, payload, signature] = token.split(".");
  if (version !== "v1" || !payload || !signature) return null;

  const given = Buffer.from(signature, "base64url");
  const expected = mac(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      u?: unknown;
      e?: unknown;
      r?: unknown;
      x?: unknown;
    };
    if (typeof parsed.u !== "string" || typeof parsed.e !== "string") return null;
    if (typeof parsed.x !== "number" || parsed.x <= Date.now()) return null;
    if (parsed.r !== undefined && parsed.r !== "admin" && parsed.r !== "user") return null;
    const role: SessionRole = parsed.r === "admin" ? "admin" : "user";
    return { userId: parsed.u, email: parsed.e, role };
  } catch {
    return null;
  }
}

/** A Secure cookie is never sent over plain http, so it follows the scheme actually in use. */
export function sessionCookieOptions(secure: boolean): {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: SESSION_TTL_MS / 1000,
  };
}
