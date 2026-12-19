export const TIKTOK_AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/";
export const TIKTOK_TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";
export const TIKTOK_REVOKE_URL = "https://open.tiktokapis.com/v2/oauth/revoke/";
export const TIKTOK_USER_INFO_URL = "https://open.tiktokapis.com/v2/user/info/";
export const TIKTOK_TRENDING_URL = "https://open.tiktokapis.com/v2/discovery/cml/trending_list/";
export const TIKTOK_CREATOR_INFO_URL = "https://open.tiktokapis.com/v2/post/publish/creator_info/query/";
export const TIKTOK_DIRECT_POST_URL = "https://open.tiktokapis.com/v2/post/publish/video/init/";
export const TIKTOK_DRAFT_UPLOAD_URL = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/";
export const TIKTOK_STATUS_URL = "https://open.tiktokapis.com/v2/post/publish/status/fetch/";

export const TIKTOK_USER_SCOPES = ["user.info.basic", "video.publish", "video.upload"] as const;
export const TIKTOK_APP_SCOPES = ["discovery.cml.read"] as const;
export const TIKTOK_REQUESTED_SCOPES = [...TIKTOK_USER_SCOPES, ...TIKTOK_APP_SCOPES] as const;

export const REGISTERED_TIKTOK_REDIRECT_URI = "https://studio.homecheff.eu/api/auth/tiktok/callback";
export const TIKTOK_OAUTH_STATE_COOKIE = "hc_tiktok_oauth_state";

export type TikTokEnvironment = "sandbox" | "production";

export type TikTokServerConfig = {
  environment: TikTokEnvironment;
  clientKey: string;
  clientSecret: string;
  redirectUri: string;
  encryptionKey: string;
};

function readEnv(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function tiktokEnvironment(): TikTokEnvironment {
  return readEnv("TIKTOK_ENVIRONMENT") === "production" ? "production" : "sandbox";
}

export function tiktokConfigReady(): boolean {
  const config = readTikTokConfig();
  return Boolean(config.clientKey && config.clientSecret && config.redirectUri && config.encryptionKey);
}

export function readTikTokConfig(): TikTokServerConfig {
  const environment = tiktokEnvironment();
  if (environment === "production") {
    return {
      environment,
      clientKey: readEnv("TIKTOK_PRODUCTION_CLIENT_KEY"),
      clientSecret: readEnv("TIKTOK_PRODUCTION_CLIENT_SECRET"),
      redirectUri: readEnv("TIKTOK_PRODUCTION_REDIRECT_URI") || REGISTERED_TIKTOK_REDIRECT_URI,
      encryptionKey: tiktokEncryptionKey(),
    };
  }
  return {
    environment: "sandbox",
    clientKey: readEnv("TIKTOK_SANDBOX_CLIENT_KEY"),
    clientSecret: readEnv("TIKTOK_SANDBOX_CLIENT_SECRET"),
    redirectUri: readEnv("TIKTOK_SANDBOX_REDIRECT_URI") || REGISTERED_TIKTOK_REDIRECT_URI,
    encryptionKey: tiktokEncryptionKey(),
  };
}

export function tiktokEncryptionKey(): string {
  const key = readEnv("TIKTOK_TOKEN_ENCRYPTION_KEY");
  if (key.length < 32) return "";
  return key;
}

export function tiktokPublicMediaOrigin(): string {
  const explicit = readEnv("TIKTOK_PUBLIC_MEDIA_ORIGIN");
  if (explicit) {
    try {
      const url = new URL(explicit);
      if (url.protocol === "https:" && url.hostname && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
        return `${url.protocol}//${url.host}`;
      }
    } catch {
      // fall through to the registered Studio domain
    }
  }
  return "https://studio.homecheff.eu";
}

export function tiktokPublicMediaUrlReady(origin = tiktokPublicMediaOrigin()): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && url.hostname === "studio.homecheff.eu";
  } catch {
    return false;
  }
}

export function publicTikTokStatus() {
  const config = readTikTokConfig();
  return {
    environment: config.environment,
    configured: tiktokConfigReady(),
    redirectRegistered: config.redirectUri === REGISTERED_TIKTOK_REDIRECT_URI,
    requestedScopes: [...TIKTOK_REQUESTED_SCOPES],
    userScopes: [...TIKTOK_USER_SCOPES],
    appScopes: [...TIKTOK_APP_SCOPES],
  };
}

export function sanitizeTikTokError(input: { code?: string | null; message?: string | null; status?: number | null }): {
  code: string;
  status: number | null;
} {
  const code = (input.code || "unknown_error").replace(/[^a-z0-9_.:-]/gi, "").slice(0, 80) || "unknown_error";
  return { code, status: input.status ?? null };
}
