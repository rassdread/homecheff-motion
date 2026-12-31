import type { serializeLibraryAsset } from "@/server/studio-library/serialize";
import {
  isStudioLibraryMp4Name,
  STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES,
  STUDIO_LIBRARY_DIRECT_MP4_MIME,
  STUDIO_LIBRARY_DIRECT_UPLOAD_URL,
} from "./studio-library-upload-contract";

export { shouldUploadStudioLibraryMp4Directly } from "./studio-library-upload-contract";

export type StudioLibraryUploadResult = {
  asset: ReturnType<typeof serializeLibraryAsset>;
  reused: boolean;
};

export class StudioLibraryUploadError extends Error {
  constructor(readonly code: string, readonly messageNl: string, readonly status?: number) {
    super(messageNl);
    this.name = "StudioLibraryUploadError";
  }
}

async function postJson<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(STUDIO_LIBRARY_DIRECT_UPLOAD_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new StudioLibraryUploadError(
      data?.code || "UPLOAD_FAILED",
      data?.messageNl || (response.status === 401 ? "Log in om je video te uploaden." : "De video kon niet worden opgeslagen. Probeer het opnieuw."),
      response.status,
    );
  }
  return data as T;
}

/**
 * Uploads a private MP4 directly to Blob, then returns the saved Library asset.
 * onProgress receives uploaded bytes, total bytes and a 0–100 percentage; 100 only
 * describes transfer, so wait for the promise before attaching the saved asset.
 * Use shouldUploadStudioLibraryMp4Directly to select this path beside the existing form POST.
 */
export async function uploadStudioLibraryMp4(
  file: File,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: { loaded: number; total: number; percentage: number }) => void;
  } = {},
): Promise<StudioLibraryUploadResult> {
  if (!isStudioLibraryMp4Name(file.name)) {
    throw new StudioLibraryUploadError("UNSUPPORTED_TYPE", "Kies een MP4-bestand met een geldige naam.");
  }
  if (file.size < 12 || file.size > STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES) {
    throw new StudioLibraryUploadError(
      file.size < 12 ? "INVALID_FILE" : "FILE_TOO_LARGE",
      file.size < 12 ? "Dit is geen geldige MP4-video." : "Deze MP4 is groter dan 64 MiB.",
    );
  }
  const { signal, onProgress } = options;
  const { upload } = await import("@vercel/blob/client");
  const { uploadId, pathname } = await postJson<{ uploadId: string; pathname: string }>(
    { op: "prepare", fileName: file.name, size: file.size },
    signal,
  );
  try {
    await upload(pathname, file, {
      access: "private",
      contentType: STUDIO_LIBRARY_DIRECT_MP4_MIME,
      multipart: true,
      handleUploadUrl: STUDIO_LIBRARY_DIRECT_UPLOAD_URL,
      clientPayload: file.name,
      abortSignal: signal,
      onUploadProgress: onProgress,
    });
  } catch {
    signal?.throwIfAborted();
    throw new StudioLibraryUploadError("UPLOAD_FAILED", "De upload is onderbroken. Probeer het opnieuw.");
  }
  return postJson<StudioLibraryUploadResult>({ op: "complete", uploadId, fileName: file.name }, signal);
}
