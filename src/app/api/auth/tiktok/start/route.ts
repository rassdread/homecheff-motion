import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { publicTikTokStatus, readTikTokConfig, tiktokConfigReady, TIKTOK_OAUTH_STATE_COOKIE, TIKTOK_USER_SCOPES } from "@/lib/tiktok/config";
import { authorizeUrl, createOAuthState } from "@/lib/tiktok/oauth-state";

export async function GET(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  if (!tiktokConfigReady()) {
    return NextResponse.json({ error: "TikTok is not configured.", code: "tiktok_not_configured", status: publicTikTokStatus() }, { status: 503 });
  }
  const config = readTikTokConfig();
  const url = new URL(request.url);
  const returnTo = url.searchParams.get("returnTo") || "/studio/app/account/linked";
  const { state } = createOAuthState({
    userId: user.id,
    environment: config.environment,
    returnTo,
    secret: config.encryptionKey,
  });
  const response = NextResponse.redirect(authorizeUrl({
    clientKey: config.clientKey,
    redirectUri: config.redirectUri,
    state,
    scopes: TIKTOK_USER_SCOPES,
  }));
  response.cookies.set(TIKTOK_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.redirectUri.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });
  return response;
}
