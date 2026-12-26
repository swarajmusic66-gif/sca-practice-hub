import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Reversible encryption (AES-256-GCM) for the admin's password view. Login still uses the bcrypt hash.
if (!process.env.PASSWORD_KEY) {
  throw new Error("PASSWORD_KEY environment variable is required");
}
const key = createHash("sha256").update(process.env.PASSWORD_KEY).digest();

export function encryptPassword(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(":");
}

/** Returns null if there is no stored copy or it was encrypted with a different key. */
export function decryptPassword(stored: string | null): string | null {
  if (!stored) return null;
  try {
    const [iv, tag, data] = stored.split(":").map((part) => Buffer.from(part, "base64"));
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
