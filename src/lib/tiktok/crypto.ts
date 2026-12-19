import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function keyBytes(secret: string): Buffer {
  if (!secret || secret.length < 32) {
    throw new Error("tiktok_encryption_key_missing");
  }
  return createHash("sha256").update(secret).digest();
}

export function userEncryptionKey(master: string, userId: string, environment: string): string {
  if (!master || master.length < 32) {
    throw new Error("tiktok_encryption_key_missing");
  }
  return createHmac("sha256", master).update(`tiktok:${environment}:${userId}`).digest("base64url");
}

export function hashMediaToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function encryptSecret(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string, secret: string): string {
  const [version, ivRaw, tagRaw, dataRaw] = payload.split(".");
  if (version !== "v1" || !ivRaw || !tagRaw || !dataRaw) {
    throw new Error("invalid_ciphertext");
  }
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(secret), Buffer.from(ivRaw, "base64url"));
  decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataRaw, "base64url")), decipher.final()]).toString("utf8");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
