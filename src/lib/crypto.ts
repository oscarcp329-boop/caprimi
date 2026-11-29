import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { requireEnv } from "./env";

/**
 * Cifrado AES-256-GCM para tokens OAuth en reposo.
 * ENCRYPTION_KEY puede ser cualquier secreto largo; se deriva a 32 bytes con SHA-256.
 * Formato: v1.<iv>.<tag>.<ciphertext> (base64url)
 */
function key() {
  return createHash("sha256").update(requireEnv("encryptionKey")).digest();
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), enc.toString("base64url")].join(".");
}

export function decrypt(payload: string): string {
  const [v, iv, tag, data] = payload.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Formato de token cifrado inválido");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

/** Firma HMAC-like para el parámetro `state` de OAuth (anti-CSRF). */
export function randomToken(bytes = 24) {
  return randomBytes(bytes).toString("base64url");
}
