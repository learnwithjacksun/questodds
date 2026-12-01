import "server-only";
import crypto from "node:crypto";

const PREFIX = "enc:v1:";

function key(): Buffer {
  const k = Buffer.from(process.env.CONFIG_ENCRYPTION_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("CONFIG_ENCRYPTION_KEY must be 32 bytes (base64)");
  return k;
}

/** True when the encryption key is present and valid, so the admin page can refuse to save without it. */
export function encryptionReady(): boolean {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

/** AES-256-GCM, random 12-byte IV per value. Format: enc:v1:<iv>.<tag>.<ciphertext> (each base64). */
export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), ct].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(value: string): string {
  if (!value.startsWith(PREFIX)) throw new Error("value is not encrypted");
  const [iv, tag, ct] = value
    .slice(PREFIX.length)
    .split(".")
    .map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !ct) throw new Error("malformed value");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}
