import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { tiktokInternalAccessState } from "@/server/tiktok/access";
import { exchangeAuthorizationCode, fetchTikTokUserInfo } from "@/lib/tiktok/api";
import { readTikTokConfig, TIKTOK_OAUTH_STATE_COOKIE } from "@/lib/tiktok/config";
import { readOAuthState } from "@/lib/tiktok/oauth-state";
import { saveTikTokConnection } from "@/server/tiktok/store";

function redirectTo(request: Request, path: string, query?: Record<string, string>) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "127.0.0.1:3000";
  const proto = request.headers.get("x-forwarded-proto") || (host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  const target = new URL(path, `${proto}://${host}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) target.searchParams.set(key, value);
  }
  const response = NextResponse.redirect(target);
  response.cookies.set(TIKTOK_OAUTH_STATE_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}

export async function GET(request: Request) {
  const access = await tiktokInternalAccessState();
  if (!access.authenticated) {
    const host = request.headers.get("host") || "127.0.0.1:3000";
    const proto = host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
    return NextResponse.redirect(new URL("/login?next=%2Fstudio%2Fapp%2Faccount%2Flinked", `${proto}://${host}`));
  }
  if (!access.allowed) {
    return redirectTo(request, "/studio/app");
  }
  const user = access.user;
  const gated = await requireTikTokInternalUser();
  if (gated instanceof NextResponse) return redirectTo(request, "/studio/app");
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) {
    return redirectTo(request, "/studio/app/account/linked", { tiktok: error === "access_denied" ? "denied" : "error" });
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";
  const cookieStore = await cookies();
  const cookieState = cookieStore.get(TIKTOK_OAUTH_STATE_COOKIE)?.value || "";
  const config = readTikTokConfig();
  const parsed = readOAuthState(state, config.encryptionKey);
  if (!code || !parsed || parsed.userId !== user.id || parsed.environment !== config.environment || cookieState !== state) {
    return redirectTo(request, "/studio/app/account/linked", { tiktok: "invalid_state" });
  }
  const exchanged = await exchangeAuthorizationCode(config, code);
  if (!exchanged.ok || !exchanged.tokens) {
    return redirectTo(request, "/studio/app/account/linked", { tiktok: exchanged.errorCode || "token_exchange_failed" });
  }
  const profile = await fetchTikTokUserInfo(exchanged.tokens.accessToken);
  const now = new Date().toISOString();
  await saveTikTokConnection({
    userId: user.id,
    environment: config.environment,
    openId: exchanged.tokens.openId || profile.openId || "",
    scope: exchanged.tokens.scope,
    displayName: profile.displayName,
    username: profile.username,
    avatarUrl: profile.avatarUrl,
    tokens: exchanged.tokens,
    connectedAt: now,
    updatedAt: now,
  });
  return redirectTo(request, parsed.returnTo, { tiktok: "connected" });
}
