/**
 * Local live-production files for isolated certification.
 * Used only when private blob storage is not authorized on this machine.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { classifyExportBlobFailure, downloadStudioMedia, isPrivateBlobConfigured, isPrivateBlobUrl, uploadCustomerMediaBlob, uploadPublicBlob, type BlobUploadParams } from "@/lib/vercel-blob-config";

export const LIVE_LOCAL_MEDIA_PREFIX = "/api/studio/live-local-media/";

function localCertificationDatabase(): boolean {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    const localHost = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    return localHost && url.pathname.includes("homecheff_phase4d1");
  } catch {
    return false;
  }
}

export function certificationLocalPersistAllowed(): boolean {
  return process.env.STUDIO_CERTIFICATION_573B === "1" && localCreativeFixtureEnabled() && localCertificationDatabase();
}

export function isLiveLocalMediaUrl(url: string): boolean {
  return url.startsWith(LIVE_LOCAL_MEDIA_PREFIX);
}

function safeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "file";
}

function localRoot(ownerId: string): string {
  return path.join(process.cwd(), ".local-media", ownerId, "live-production");
}

export function resolveLiveLocalMediaFile(ownerId: string, assetId: string): string | null {
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(ownerId) || !/^[a-f0-9]{32}$/.test(assetId)) return null;
  const file = path.join(localRoot(ownerId), assetId);
  const root = localRoot(ownerId);
  if (!file.startsWith(root + path.sep) && file !== root) return null;
  return file;
}

export function liveLocalMediaAssetId(url: string): { ownerId: string; assetId: string } | null {
  if (!isLiveLocalMediaUrl(url)) return null;
  const parts = url.slice(LIVE_LOCAL_MEDIA_PREFIX.length).split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  const ownerId = decodeURIComponent(parts[0] ?? "");
  const assetId = decodeURIComponent(parts[1] ?? "");
  if (!resolveLiveLocalMediaFile(ownerId, assetId)) return null;
  return { ownerId, assetId };
}

export async function writeLiveLocalMedia(input: {
  ownerId: string;
  pathname: string;
  body: Buffer | string;
  contentType: string;
}): Promise<{ url: string; pathname: string }> {
  const bytes = typeof input.body === "string" ? Buffer.from(input.body, "utf8") : Buffer.from(input.body);
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  const assetId = createHash("sha256").update(`${input.ownerId}:${input.pathname}:${contentHash}`).digest("hex").slice(0, 32);
  const file = resolveLiveLocalMediaFile(input.ownerId, assetId);
  if (!file) throw new Error("LOCAL_MEDIA_PATH");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  await writeFile(`${file}.json`, JSON.stringify({
    contentType: input.contentType,
    pathname: input.pathname,
    fileName: safeSegment(path.basename(input.pathname)),
    bytes: bytes.length,
  }));
  return {
    url: `${LIVE_LOCAL_MEDIA_PREFIX}${encodeURIComponent(input.ownerId)}/${assetId}`,
    pathname: input.pathname,
  };
}

export async function readLiveLocalMedia(url: string): Promise<{ bytes: Buffer; contentType: string; filePath: string }> {
  const parsed = liveLocalMediaAssetId(url);
  if (!parsed) throw new Error("MEDIA_DOWNLOAD_FAILED");
  const filePath = resolveLiveLocalMediaFile(parsed.ownerId, parsed.assetId);
  if (!filePath) throw new Error("MEDIA_DOWNLOAD_FAILED");
  const bytes = await readFile(filePath);
  let contentType = "application/octet-stream";
  try {
    const meta = JSON.parse(await readFile(`${filePath}.json`, "utf8")) as { contentType?: string };
    if (typeof meta.contentType === "string" && meta.contentType) contentType = meta.contentType;
  } catch {
    contentType = "application/octet-stream";
  }
  return { bytes, contentType, filePath };
}

export async function persistLiveProductionBytes(params: BlobUploadParams & { ownerId: string }): Promise<{ url: string; pathname: string }> {
  try {
    return await uploadCustomerMediaBlob(params);
  } catch (error) {
    if (!certificationLocalPersistAllowed()) throw error;
    const code = classifyExportBlobFailure(error);
    if (isPrivateBlobConfigured() && code !== "EXPORT_UPLOAD_AUTH_FAILED") throw error;
    const body = typeof params.body === "string" || Buffer.isBuffer(params.body) || params.body instanceof Uint8Array
      ? params.body
      : Buffer.from(params.body as ArrayBuffer);
    return writeLiveLocalMedia({
      ownerId: params.ownerId,
      pathname: params.pathname,
      body: typeof body === "string" ? body : Buffer.from(body),
      contentType: params.contentType,
    });
  }
}

const VIDU_INLINE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

function imageDataUrl(bytes: Buffer, contentType: string): string {
  const mime = contentType.startsWith("image/") ? contentType.split(";")[0] : "image/png";
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

async function reachablePrivateMedia(url: string, kind: "image" | "audio" | "video"): Promise<string> {
  const response = await downloadStudioMedia(url);
  if (!response.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (kind === "image" && bytes.length >= VIDU_INLINE_IMAGE_MAX_BYTES) throw new Error("VIDU_IMAGE_TOO_LARGE");
  const fallbackType = kind === "image" ? "image/png" : kind === "audio" ? "audio/mpeg" : "video/mp4";
  const headerType = response.headers.get("content-type") || "";
  const contentType = !headerType || headerType.includes("octet-stream") ? fallbackType : headerType;
  const extension = kind === "image" ? (contentType.includes("jpeg") || contentType.includes("jpg") ? "jpg" : "png") : kind === "audio" ? (contentType.includes("wav") ? "wav" : "mp3") : "mp4";
  const uploaded = await uploadPublicBlob({
    pathname: `studio/provider-handoff/${createHash("sha256").update(bytes).digest("hex").slice(0, 24)}.${extension}`,
    body: bytes,
    contentType,
    addRandomSuffix: true,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-provider-copy", provider: "vercel_blob" },
  });
  const probe = await fetch(uploaded.url, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!probe.ok) throw new Error("PROVIDER_MEDIA_UNREACHABLE");
  return uploaded.url;
}

export async function viduReachableMedia(url: string, kind: "image" | "audio" | "video"): Promise<string> {
  if (url.startsWith("data:")) return url;
  if (isPrivateBlobUrl(url)) return reachablePrivateMedia(url, kind);
  if (url.startsWith("https://")) return url;
  if (!isLiveLocalMediaUrl(url)) return url;
  const media = await readLiveLocalMedia(url);
  if (kind === "image" && media.bytes.length < VIDU_INLINE_IMAGE_MAX_BYTES) {
    return imageDataUrl(media.bytes, media.contentType);
  }
  const uploaded = await uploadPublicBlob({
    pathname: `studio/certification-573b/${createHash("sha256").update(media.bytes).digest("hex").slice(0, 24)}`,
    body: media.bytes,
    contentType: media.contentType,
    addRandomSuffix: true,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-provider-copy", provider: "vercel_blob" },
  });
  return uploaded.url;
}
