/**
 * Short-lived provider fetch URLs for private Studio plates.
 * Vidu must download a public HTTPS image; private blob hosts stay closed.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { isPrivateBlobUrl } from "@/lib/vercel-blob-config";

const PROVIDER_MEDIA_TTL_MS = 15 * 60 * 1000;

function providerMediaSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) throw new Error("PROVIDER_MEDIA_SECRET_MISSING");
  return secret;
}

function providerMediaOrigin(): string {
  const configured =
    process.env.NEXT_PUBLIC_STUDIO_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.PUBLIC_BASE_URL?.trim() ||
    "";
  if (configured.startsWith("https://") && !configured.includes("localhost")) {
    return configured.replace(/\/$/, "");
  }
  return "https://studio.homecheff.eu";
}

function signPayload(expiresAt: number, encodedUrl: string): string {
  return createHmac("sha256", providerMediaSecret()).update(`${expiresAt}.${encodedUrl}`).digest("base64url");
}

export function signProviderMediaUrl(privateUrl: string, now = Date.now()): string {
  if (!isPrivateBlobUrl(privateUrl)) throw new Error("PROVIDER_MEDIA_URL");
  const expiresAt = now + PROVIDER_MEDIA_TTL_MS;
  const encodedUrl = Buffer.from(privateUrl, "utf8").toString("base64url");
  const signature = signPayload(expiresAt, encodedUrl);
  const url = new URL("/api/studio/provider-media", `${providerMediaOrigin()}/`);
  url.searchParams.set("u", encodedUrl);
  url.searchParams.set("exp", String(expiresAt));
  url.searchParams.set("sig", signature);
  return url.toString();
}

export function readSignedProviderMediaUrl(input: {
  encodedUrl?: string | null;
  expiresAt?: string | null;
  signature?: string | null;
  now?: number;
}): string | null {
  const encodedUrl = input.encodedUrl?.trim() ?? "";
  const signature = input.signature?.trim() ?? "";
  const expiresAt = Number(input.expiresAt);
  const now = input.now ?? Date.now();
  if (!encodedUrl || !signature || !Number.isFinite(expiresAt) || expiresAt <= now) return null;
  const expected = signPayload(expiresAt, encodedUrl);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const privateUrl = Buffer.from(encodedUrl, "base64url").toString("utf8");
    return isPrivateBlobUrl(privateUrl) ? privateUrl : null;
  } catch {
    return null;
  }
}
