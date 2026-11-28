import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function encryptionEnabled(): boolean {
  return Boolean(process.env.CORTEXGATE_SECRET);
}

// Threat: a database dump or a backup file leaking every upstream API key at rest.
export function seal(
  plaintext: string,
  passphrase: string | undefined = process.env.CORTEXGATE_SECRET,
): string {
  if (!passphrase) return plaintext;
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(
    "aes-256-gcm",
    createHash("sha256").update(passphrase).digest(),
    iv,
  );
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function open(
  stored: string,
  passphrase: string | undefined = process.env.CORTEXGATE_SECRET,
): string {
  if (!stored.startsWith(PREFIX)) return stored;
  if (!passphrase) {
    throw new Error(
      "A stored provider credential is encrypted, but CORTEXGATE_SECRET is not set.",
    );
  }
  const raw = Buffer.from(stored.slice(PREFIX.length), "base64");
  if (raw.length < IV_BYTES + TAG_BYTES) {
    throw new Error("A stored provider credential is encrypted but malformed.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    createHash("sha256").update(passphrase).digest(),
    raw.subarray(0, IV_BYTES),
  );
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  try {
    return Buffer.concat([
      decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error(
      "A stored provider credential could not be decrypted: CORTEXGATE_SECRET may not match the one that sealed it, or the stored value may be corrupted.",
    );
  }
}
