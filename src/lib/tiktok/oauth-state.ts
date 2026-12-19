import { createHmac } from "node:crypto";
import { randomToken, safeEqual } from "@/lib/tiktok/crypto";
import type { TikTokEnvironment } from "@/lib/tiktok/config";

export type TikTokOAuthState = {
  nonce: string;
  userId: string;
  environment: TikTokEnvironment;
  returnTo: string;
  createdAt: number;
};

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createOAuthState(input: {
  userId: string;
  environment: TikTokEnvironment;
  returnTo?: string;
  secret: string;
}): { state: string; record: TikTokOAuthState } {
  const record: TikTokOAuthState = {
    nonce: randomToken(18),
    userId: input.userId,
    environment: input.environment,
    returnTo: input.returnTo && input.returnTo.startsWith("/") ? input.returnTo : "/studio/app/account/linked",
    createdAt: Date.now(),
  };
  const body = Buffer.from(JSON.stringify(record), "utf8").toString("base64url");
  return { state: `${body}.${sign(body, input.secret)}`, record };
}

export function readOAuthState(state: string, secret: string, maxAgeMs = 10 * 60 * 1000): TikTokOAuthState | null {
  const [body, signature] = state.split(".");
  if (!body || !signature) return null;
  if (!safeEqual(signature, sign(body, secret))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TikTokOAuthState;
    if (!parsed.nonce || !parsed.userId || !parsed.environment) return null;
    if (Date.now() - parsed.createdAt > maxAgeMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function authorizeUrl(input: {
  clientKey: string;
  redirectUri: string;
  state: string;
  scopes?: readonly string[];
}): string {
  const params = new URLSearchParams({
    client_key: input.clientKey,
    response_type: "code",
    scope: (input.scopes ?? ["user.info.basic", "video.publish", "video.upload"]).join(","),
    redirect_uri: input.redirectUri,
    state: input.state,
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}
