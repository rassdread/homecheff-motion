import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { get, head, put } from "@vercel/blob";

export const EXPORT_BLOB_UPLOAD_CODES = [
  "EXPORT_UPLOAD_AUTH_FAILED",
  "EXPORT_UPLOAD_FAILED",
] as const;

export type ExportBlobUploadCode = (typeof EXPORT_BLOB_UPLOAD_CODES)[number];

export type ExportBlobUploadContext = {
  projectId?: string;
  requestId?: string;
  uploadTarget: string;
  provider: string;
};

export type BlobUploadParams = {
  pathname: string;
  body: Buffer | Uint8Array | Blob | ArrayBuffer | string;
  contentType: string;
  addRandomSuffix?: boolean;
  allowOverwrite?: boolean;
  context: ExportBlobUploadContext;
};

export class ExportBlobUploadError extends Error {
  readonly code: ExportBlobUploadCode;
  readonly projectId?: string;
  readonly requestId: string;
  readonly uploadTarget: string;
  readonly provider: string;

  constructor(params: ExportBlobUploadContext & { code: ExportBlobUploadCode; cause?: unknown }) {
    const safeMessage =
      params.code === "EXPORT_UPLOAD_AUTH_FAILED"
        ? "EXPORT_UPLOAD_AUTH_FAILED"
        : "EXPORT_UPLOAD_FAILED";
    super(safeMessage);
    this.name = "ExportBlobUploadError";
    this.code = params.code;
    this.projectId = params.projectId;
    this.requestId = params.requestId ?? randomUUID();
    this.uploadTarget = params.uploadTarget;
    this.provider = params.provider;
    if (params.cause instanceof Error && params.cause.stack) {
      this.cause = params.cause;
    }
  }
}

export function getBlobReadWriteToken(): string | null {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() || null;
}

export function getPrivateBlobReadWriteToken(): string | null {
  return process.env.PRIVATE_BLOB_READ_WRITE_TOKEN?.trim() || null;
}

export function isBlobTokenConfigured(): boolean {
  return Boolean(getBlobReadWriteToken());
}

export function isPrivateBlobConfigured(): boolean {
  return Boolean(getPrivateBlobReadWriteToken());
}

/** Safe startup log — never prints token value. */
export function logBlobConfigStatus(service: string): void {
  console.info("[blob-config]", {
    service,
    "token-present": isBlobTokenConfigured(),
    "private-token-present": isPrivateBlobConfigured(),
  });
}

export function isBlobAccessDeniedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  return (
    lower.includes("access denied") ||
    lower.includes("valid token") ||
    lower.includes("no token found") ||
    lower.includes("blob_read_write_token") ||
    lower.includes("private_blob_read_write_token") ||
    lower.includes("unauthorized") ||
    (lower.includes("vercel blob") &&
      (lower.includes("denied") || lower.includes("token") || lower.includes("auth")))
  );
}

export function classifyExportBlobFailure(error: unknown): ExportBlobUploadCode {
  if (error instanceof ExportBlobUploadError) {
    return error.code;
  }
  if (!isPrivateBlobConfigured() || isBlobAccessDeniedError(error)) {
    return "EXPORT_UPLOAD_AUTH_FAILED";
  }
  return "EXPORT_UPLOAD_FAILED";
}

export function exportBlobErrorMessage(code: ExportBlobUploadCode): string {
  if (code === "EXPORT_UPLOAD_AUTH_FAILED") {
    return "Final video upload failed: blob storage is not authorized. Check PRIVATE_BLOB_READ_WRITE_TOKEN on the render worker.";
  }
  return "Final video upload failed.";
}

export function logExportBlobUploadFailure(
  error: unknown,
  context: ExportBlobUploadContext & { phase: string }
): void {
  const code = classifyExportBlobFailure(error);
  const requestId =
    error instanceof ExportBlobUploadError ? error.requestId : context.requestId ?? randomUUID();
  const projectId =
    error instanceof ExportBlobUploadError ? error.projectId : context.projectId;
  const logMessage =
    error instanceof Error ? error.message : String(error);
  console.error("[export-blob-upload]", {
    phase: context.phase,
    code,
    projectId,
    requestId,
    uploadTarget: context.uploadTarget,
    provider: context.provider,
    tokenPresent: isPrivateBlobConfigured(),
    logMessage: logMessage.slice(0, 300),
  });
}

function putBodyOf(body: BlobUploadParams["body"]): Buffer | Blob | ArrayBuffer {
  if (typeof body === "string") return Buffer.from(body, "utf8");
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  return body;
}

async function putWithAccess(
  params: BlobUploadParams,
  access: "public" | "private",
  token: string | null
): Promise<{ url: string; pathname: string }> {
  if (!token) {
    throw new ExportBlobUploadError({
      code: "EXPORT_UPLOAD_AUTH_FAILED",
      ...params.context,
    });
  }
  try {
    const blob = await put(params.pathname, putBodyOf(params.body), {
      access,
      contentType: params.contentType,
      addRandomSuffix: params.addRandomSuffix ?? false,
      allowOverwrite: params.allowOverwrite ?? false,
      token,
    });
    return { url: blob.url, pathname: blob.pathname };
  } catch (error) {
    logExportBlobUploadFailure(error, { ...params.context, phase: "put" });
    throw new ExportBlobUploadError({
      code: isBlobAccessDeniedError(error)
        ? "EXPORT_UPLOAD_AUTH_FAILED"
        : "EXPORT_UPLOAD_FAILED",
      ...params.context,
      cause: error,
    });
  }
}

/** Public store only. Never used as a fallback for private customer media. */
export async function uploadPublicBlob(params: BlobUploadParams): Promise<{ url: string; pathname: string }> {
  return putWithAccess(params, "public", getBlobReadWriteToken());
}

/** Private customer media. Fails closed when the private store token is missing. */
export async function uploadPrivateBlob(params: BlobUploadParams): Promise<{ url: string; pathname: string }> {
  return putWithAccess(params, "private", getPrivateBlobReadWriteToken());
}

export async function uploadCustomerMediaBlob(params: BlobUploadParams): Promise<{ url: string; pathname: string }> {
  return uploadPrivateBlob(params);
}

export function isPrivateBlobUrl(url: string): boolean {
  try {
    return new URL(url).host.includes(".private.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export function isPublicBlobUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.endsWith(".public.blob.vercel-storage.com") || host.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export async function fetchStudioBlob(url: string, range?: string | null): Promise<Response> {
  if (!isPrivateBlobUrl(url)) {
    return fetch(url, { headers: range ? { range } : undefined });
  }
  const token = getPrivateBlobReadWriteToken();
  if (!token) return new Response(null, { status: 401 });
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (range) headers.range = range;
  return fetch(url, { headers });
}

export async function downloadStudioMedia(url: string, timeoutMs = 120_000): Promise<Response> {
  if (!isPrivateBlobUrl(url)) {
    return fetch(url, { redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  }
  const token = getPrivateBlobReadWriteToken();
  if (!token) return new Response(null, { status: 401 });
  return fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function headPathname(pathname: string, token: string | null): Promise<string | null> {
  if (!token) return null;
  try {
    const meta = await head(pathname, { token });
    return meta.url?.trim() || null;
  } catch {
    return null;
  }
}

export async function resolvePublicBlobUrlByPathname(pathname: string): Promise<string | null> {
  const privateUrl = await headPathname(pathname, getPrivateBlobReadWriteToken());
  if (privateUrl) return privateUrl;
  return headPathname(pathname, getBlobReadWriteToken());
}

export async function readStudioBlobJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetchStudioBlob(url);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
