import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { get, put } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { hashMediaToken, randomToken } from "@/lib/tiktok/crypto";
import { readTikTokConfig, tiktokPublicMediaOrigin, tiktokPublicMediaUrlReady } from "@/lib/tiktok/config";
import { getPrivateBlobReadWriteToken, isPrivateBlobConfigured } from "@/lib/vercel-blob-config";

const GRANT_TTL_MS = 2 * 60 * 60 * 1000;

export type CreatedMediaGrant = {
  token: string;
  publicUrl: string;
  localUrl: string;
  expiresAt: string;
  bytes: number;
  publicReady: boolean;
};

function shouldUseBlob(): boolean {
  return process.env.VERCEL === "1" || process.env.TIKTOK_MEDIA_STORAGE === "blob";
}

export async function createTikTokMediaGrant(input: {
  userId: string;
  filePath: string;
  requestOrigin: string;
}): Promise<CreatedMediaGrant> {
  const info = await stat(input.filePath);
  const token = randomToken(32);
  const environment = readTikTokConfig().environment;
  let storageKind = "local";
  let storageKey = input.filePath;

  if (shouldUseBlob()) {
    if (!isPrivateBlobConfigured()) {
      throw new Error("blob_token_missing");
    }
    const pathname = `tiktok-exports/${environment}/${input.userId}/${token}.mp4`;
    const uploaded = await put(pathname, await readFile(input.filePath), {
      access: "private",
      contentType: "video/mp4",
      addRandomSuffix: false,
      allowOverwrite: true,
      token: getPrivateBlobReadWriteToken() ?? undefined,
      cacheControlMaxAge: 60,
    });
    storageKind = "blob";
    storageKey = uploaded.pathname || pathname;
  }

  const expiresAt = new Date(Date.now() + GRANT_TTL_MS);
  await prisma.tikTokMediaGrant.create({
    data: {
      userId: input.userId,
      environment,
      tokenHash: hashMediaToken(token),
      storageKind,
      storageKey,
      contentType: "video/mp4",
      bytes: info.size,
      expiresAt,
    },
  });

  const publicOrigin = tiktokPublicMediaOrigin();
  return {
    token,
    publicUrl: `${publicOrigin}/api/tiktok/media/${token}`,
    localUrl: `${input.requestOrigin.replace(/\/$/, "")}/api/tiktok/media/${token}`,
    expiresAt: expiresAt.toISOString(),
    bytes: info.size,
    publicReady: tiktokPublicMediaUrlReady(publicOrigin),
  };
}

export async function readTikTokMediaGrant(token: string) {
  if (!token || token.length < 16) return null;
  const row = await prisma.tikTokMediaGrant.findUnique({
    where: { tokenHash: hashMediaToken(token) },
  });
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) return null;
  return row;
}

export async function openTikTokMediaStream(grant: { storageKind: string; storageKey: string; bytes: number; contentType: string }) {
  if (grant.storageKind === "blob") {
    const result = await get(grant.storageKey, {
      access: "private",
      token: getPrivateBlobReadWriteToken() ?? undefined,
      useCache: false,
    });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return {
      stream: result.stream,
      bytes: result.blob.size || grant.bytes,
      contentType: result.blob.contentType || grant.contentType,
    };
  }
  const info = await stat(grant.storageKey);
  return {
    stream: createReadStream(grant.storageKey) as unknown as ReadableStream,
    bytes: info.size,
    contentType: grant.contentType,
  };
}

export async function verifyMediaUrl(url: string): Promise<{
  ok: boolean;
  status: number;
  redirected: boolean;
  contentType: string | null;
  bytes: number | null;
}> {
  const response = await fetch(url, { method: "GET", redirect: "manual", cache: "no-store" });
  const redirected = response.status >= 300 && response.status < 400;
  const length = response.headers.get("content-length");
  return {
    ok: response.status === 200 && !redirected,
    status: response.status,
    redirected,
    contentType: response.headers.get("content-type"),
    bytes: length ? Number(length) : null,
  };
}
