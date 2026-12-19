import {
  TIKTOK_CREATOR_INFO_URL,
  TIKTOK_DIRECT_POST_URL,
  TIKTOK_DRAFT_UPLOAD_URL,
  TIKTOK_REVOKE_URL,
  TIKTOK_STATUS_URL,
  TIKTOK_TOKEN_URL,
  TIKTOK_USER_INFO_URL,
  sanitizeTikTokError,
  type TikTokServerConfig,
} from "@/lib/tiktok/config";
import type { CreatorInfoView, DirectPostDraft, PrivacyLevel } from "@/lib/tiktok/publish-rules";

export type TikTokTokenSet = {
  accessToken: string;
  refreshToken: string;
  openId: string;
  scope: string;
  expiresAt: number;
  refreshExpiresAt: number;
};

async function formPost(url: string, body: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Cache-Control": "no-cache",
    },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { response, payload };
}

export async function requestClientAccessToken(config: TikTokServerConfig): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  accessToken: string | null;
  expiresIn: number | null;
}> {
  const { response, payload } = await formPost(TIKTOK_TOKEN_URL, {
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    grant_type: "client_credentials",
  });
  const accessToken = typeof payload.access_token === "string" ? payload.access_token : null;
  const errorCode = typeof payload.error === "string" ? payload.error : null;
  return {
    ok: Boolean(accessToken) && response.ok,
    httpStatus: response.status,
    errorCode: accessToken ? null : sanitizeTikTokError({ code: errorCode, status: response.status }).code,
    accessToken,
    expiresIn: typeof payload.expires_in === "number" ? payload.expires_in : null,
  };
}

function parseUserTokens(payload: Record<string, unknown>): TikTokTokenSet | null {
  if (typeof payload.access_token !== "string" || typeof payload.refresh_token !== "string") return null;
  const now = Date.now();
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    openId: typeof payload.open_id === "string" ? payload.open_id : "",
    scope: typeof payload.scope === "string" ? payload.scope : "",
    expiresAt: now + (typeof payload.expires_in === "number" ? payload.expires_in : 7200) * 1000,
    refreshExpiresAt: now + (typeof payload.refresh_expires_in === "number" ? payload.refresh_expires_in : 15552000) * 1000,
  };
}

export async function exchangeAuthorizationCode(config: TikTokServerConfig, code: string): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  tokens: TikTokTokenSet | null;
}> {
  const { response, payload } = await formPost(TIKTOK_TOKEN_URL, {
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
  });
  const tokens = parseUserTokens(payload);
  return {
    ok: Boolean(tokens) && response.ok,
    httpStatus: response.status,
    errorCode: tokens ? null : sanitizeTikTokError({ code: typeof payload.error === "string" ? payload.error : null, status: response.status }).code,
    tokens,
  };
}

export async function refreshUserAccessToken(config: TikTokServerConfig, refreshToken: string): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  tokens: TikTokTokenSet | null;
}> {
  const { response, payload } = await formPost(TIKTOK_TOKEN_URL, {
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const tokens = parseUserTokens(payload);
  return {
    ok: Boolean(tokens) && response.ok,
    httpStatus: response.status,
    errorCode: tokens ? null : sanitizeTikTokError({ code: typeof payload.error === "string" ? payload.error : null, status: response.status }).code,
    tokens,
  };
}

export async function revokeUserAccessToken(config: TikTokServerConfig, accessToken: string): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
}> {
  const { response, payload } = await formPost(TIKTOK_REVOKE_URL, {
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    token: accessToken,
  });
  const errorCode = typeof payload.error === "string" ? payload.error : null;
  return {
    ok: response.ok && !errorCode,
    httpStatus: response.status,
    errorCode: errorCode ? sanitizeTikTokError({ code: errorCode, status: response.status }).code : null,
  };
}

export async function fetchTikTokUserInfo(accessToken: string): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  username: string | null;
  openId: string | null;
}> {
  const fields = "open_id,union_id,avatar_url,avatar_url_100,display_name";
  const response = await fetch(`${TIKTOK_USER_INFO_URL}?fields=${encodeURIComponent(fields)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { user?: { display_name?: string; avatar_url?: string; username?: string; open_id?: string } };
    error?: { code?: string };
  };
  const errorCode = payload.error?.code && payload.error.code !== "ok" ? payload.error.code : null;
  const user = payload.data?.user;
  return {
    ok: response.ok && !errorCode,
    httpStatus: response.status,
    errorCode: errorCode ? sanitizeTikTokError({ code: errorCode, status: response.status }).code : null,
    displayName: user?.display_name ?? null,
    avatarUrl: user?.avatar_url ?? null,
    username: user?.username ?? null,
    openId: user?.open_id ?? null,
  };
}

export async function queryCreatorInfo(accessToken: string): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  creator: CreatorInfoView | null;
}> {
  const response = await fetch(TIKTOK_CREATOR_INFO_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: {
      creator_avatar_url?: string;
      creator_username?: string;
      creator_nickname?: string;
      privacy_level_options?: string[];
      comment_disabled?: boolean;
      duet_disabled?: boolean;
      stitch_disabled?: boolean;
      max_video_post_duration_sec?: number;
    };
    error?: { code?: string };
  };
  const errorCode = payload.error?.code && payload.error.code !== "ok" ? payload.error.code : null;
  if (!payload.data || errorCode) {
    return {
      ok: false,
      httpStatus: response.status,
      errorCode: sanitizeTikTokError({ code: errorCode, status: response.status }).code,
      creator: null,
    };
  }
  const options = (payload.data.privacy_level_options ?? []).filter((item): item is PrivacyLevel =>
    item === "PUBLIC_TO_EVERYONE" || item === "MUTUAL_FOLLOW_FRIENDS" || item === "FOLLOWER_OF_CREATOR" || item === "SELF_ONLY",
  );
  return {
    ok: true,
    httpStatus: response.status,
    errorCode: null,
    creator: {
      nickname: payload.data.creator_nickname || payload.data.creator_username || "TikTok",
      username: payload.data.creator_username ?? null,
      avatarUrl: payload.data.creator_avatar_url ?? null,
      privacyLevelOptions: options,
      commentDisabled: payload.data.comment_disabled === true,
      duetDisabled: payload.data.duet_disabled === true,
      stitchDisabled: payload.data.stitch_disabled === true,
      maxVideoPostDurationSec: typeof payload.data.max_video_post_duration_sec === "number" ? payload.data.max_video_post_duration_sec : null,
      canPost: !["reached_active_user_cap", "spam_risk_too_many_posts", "spam_risk_user_banned_from_posting"].includes(errorCode || ""),
      blockReason: null,
    },
  };
}

export function fileUploadChunks(videoSize: number): { chunkSize: number; totalChunkCount: number } {
  if (videoSize < 5 * 1024 * 1024) {
    return { chunkSize: videoSize, totalChunkCount: 1 };
  }
  const chunkSize = 10 * 1024 * 1024;
  const totalChunkCount = Math.ceil(videoSize / chunkSize);
  if (totalChunkCount === 1) return { chunkSize: videoSize, totalChunkCount: 1 };
  return { chunkSize, totalChunkCount };
}

function directPostInfo(draft: DirectPostDraft) {
  return {
    title: `${draft.title}${draft.hashtags ? ` ${draft.hashtags}` : ""}`.trim(),
    privacy_level: draft.privacyLevel,
    disable_comment: !draft.allowComment,
    disable_duet: !draft.allowDuet,
    disable_stitch: !draft.allowStitch,
    brand_content_toggle: draft.commercialToggle && draft.brandedContent,
    brand_organic_toggle: draft.commercialToggle && draft.ownBrand,
    is_aigc: draft.isAigc,
    ...(draft.musicSoundId ? { music_sound_info: { music_sound_id: draft.musicSoundId } } : {}),
  };
}

export async function initDirectPost(input: {
  accessToken: string;
  draft: DirectPostDraft;
  videoSize?: number;
  videoUrl?: string;
  transfer?: "FILE_UPLOAD" | "PULL_FROM_URL";
}): Promise<{ ok: boolean; httpStatus: number; errorCode: string | null; publishId: string | null; uploadUrl: string | null }> {
  const transfer = input.transfer ?? (input.videoUrl ? "PULL_FROM_URL" : "FILE_UPLOAD");
  const chunks = fileUploadChunks(input.videoSize ?? 0);
  const source_info = transfer === "PULL_FROM_URL"
    ? { source: "PULL_FROM_URL", video_url: input.videoUrl }
    : {
        source: "FILE_UPLOAD",
        video_size: input.videoSize,
        chunk_size: chunks.chunkSize,
        total_chunk_count: chunks.totalChunkCount,
      };
  const response = await fetch(TIKTOK_DIRECT_POST_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      post_info: directPostInfo(input.draft),
      source_info,
    }),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { publish_id?: string; upload_url?: string };
    error?: { code?: string };
  };
  const errorCode = payload.error?.code && payload.error.code !== "ok" ? payload.error.code : null;
  return {
    ok: response.ok && !errorCode && Boolean(payload.data?.publish_id),
    httpStatus: response.status,
    errorCode: errorCode ? sanitizeTikTokError({ code: errorCode, status: response.status }).code : null,
    publishId: payload.data?.publish_id ?? null,
    uploadUrl: payload.data?.upload_url ?? null,
  };
}

export async function initDraftUpload(input: {
  accessToken: string;
  videoSize?: number;
  videoUrl?: string;
  transfer?: "FILE_UPLOAD" | "PULL_FROM_URL";
}): Promise<{ ok: boolean; httpStatus: number; errorCode: string | null; publishId: string | null; uploadUrl: string | null }> {
  const transfer = input.transfer ?? (input.videoUrl ? "PULL_FROM_URL" : "FILE_UPLOAD");
  const chunks = fileUploadChunks(input.videoSize ?? 0);
  const source_info = transfer === "PULL_FROM_URL"
    ? { source: "PULL_FROM_URL", video_url: input.videoUrl }
    : {
        source: "FILE_UPLOAD",
        video_size: input.videoSize,
        chunk_size: chunks.chunkSize,
        total_chunk_count: chunks.totalChunkCount,
      };
  const response = await fetch(TIKTOK_DRAFT_UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      source_info,
    }),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { publish_id?: string; upload_url?: string };
    error?: { code?: string };
  };
  const errorCode = payload.error?.code && payload.error.code !== "ok" ? payload.error.code : null;
  return {
    ok: response.ok && !errorCode && Boolean(payload.data?.publish_id),
    httpStatus: response.status,
    errorCode: errorCode ? sanitizeTikTokError({ code: errorCode, status: response.status }).code : null,
    publishId: payload.data?.publish_id ?? null,
    uploadUrl: payload.data?.upload_url ?? null,
  };
}

export async function uploadVideoFile(uploadUrl: string, file: Buffer): Promise<{ ok: boolean; httpStatus: number }> {
  const { chunkSize, totalChunkCount } = fileUploadChunks(file.length);
  let offset = 0;
  for (let index = 0; index < totalChunkCount; index += 1) {
    const end = index === totalChunkCount - 1 ? file.length : Math.min(file.length, offset + chunkSize);
    const chunk = file.subarray(offset, end);
    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(chunk.length),
        "Content-Range": `bytes ${offset}-${end - 1}/${file.length}`,
      },
      body: new Uint8Array(chunk),
    });
    if (!(response.status === 206 || response.status === 201)) {
      return { ok: false, httpStatus: response.status };
    }
    offset = end;
  }
  return { ok: true, httpStatus: 201 };
}

export async function fetchPublishStatus(accessToken: string, publishId: string): Promise<{
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  status: string | null;
  failReason: string | null;
}> {
  const response = await fetch(TIKTOK_STATUS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({ publish_id: publishId }),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { status?: string; fail_reason?: string };
    error?: { code?: string };
  };
  const errorCode = payload.error?.code && payload.error.code !== "ok" ? payload.error.code : null;
  return {
    ok: response.ok && !errorCode,
    httpStatus: response.status,
    errorCode: errorCode ? sanitizeTikTokError({ code: errorCode, status: response.status }).code : null,
    status: payload.data?.status ?? null,
    failReason: payload.data?.fail_reason ?? null,
  };
}
