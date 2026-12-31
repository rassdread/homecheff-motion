import { BlobNotFoundError, del, head, type HeadBlobResult } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { planMediaAnalysis } from "@/lib/studio-2-media";
import {
  directStudioLibraryMp4Path,
  isStudioLibraryMp4Header,
  matchesDirectStudioLibraryBlobUrl,
  STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES,
  STUDIO_LIBRARY_DIRECT_MP4_MIME,
} from "@/lib/studio-library-upload-contract";
import type { StudioLibraryAssetRow } from "@/server/studio-library/library-asset-service";

const SOURCE_KIND = "customer_upload";
export const DIRECT_UPLOAD_RESERVATION_MS = 30 * 60_000;
// Keep the quota held beyond the upload token's lifetime, for validation/callbacks.
export const DIRECT_UPLOAD_FINALIZE_WINDOW_MS = 5 * 60_000;

export async function findDirectUploadHold(ownerId: string, uploadId: string) {
  return prisma.studioStorageReservation.findFirst({
    where: { userId: ownerId, id: uploadId },
    select: { bytes: true, expiresAt: true, status: true },
  });
}

type FinalizeResult =
  | { ok: true; asset: StudioLibraryAssetRow; reused: boolean }
  | { ok: false; code: "UPLOAD_EXPIRED" | "UPLOAD_NOT_READY" | "INVALID_FILE" | "STORE_FAILED" };

async function readMp4Magic(blob: HeadBlobResult, token: string): Promise<boolean> {
  // Use only the URL returned by our private store's pathname lookup. Never follow redirects.
  const response = await fetch(blob.url, {
    headers: { Authorization: `Bearer ${token}`, Range: "bytes=0-11", "If-Match": blob.etag },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("Unable to read upload header");
  }
  const reader = response.body.getReader();
  const header = new Uint8Array(12);
  let length = 0;
  try {
    while (length < header.length) {
      const { done, value } = await reader.read();
      if (done) return false;
      const slice = value.subarray(0, header.length - length);
      header.set(slice, length);
      length += slice.length;
    }
    return isStudioLibraryMp4Header(header);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function finalizeStudioLibraryDirectUpload(input: {
  ownerId: string;
  uploadId: string;
  fileName: string;
  token: string;
}): Promise<FinalizeResult> {
  const { ownerId, uploadId, token } = input;
  const pathname = directStudioLibraryMp4Path(ownerId, uploadId);
  if (!pathname) return { ok: false, code: "UPLOAD_EXPIRED" };
  const sourceId = `direct:${uploadId}`;
  const identity = { ownerId, sourceKind: SOURCE_KIND, sourceId, storageKey: pathname, deletedAt: null };
  const saved = await prisma.studioLibraryAsset.findFirst({ where: identity });
  if (saved) return { ok: true, asset: saved, reused: true };

  const hold = await findDirectUploadHold(ownerId, uploadId);
  if (!hold || hold.status === "COMMITTED") return { ok: false, code: "UPLOAD_EXPIRED" };
  let blob: HeadBlobResult;
  try {
    blob = await head(pathname, { token });
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) return { ok: false, code: "STORE_FAILED" };
    if (hold.status === "REJECTED") return { ok: false, code: "INVALID_FILE" };
    return { ok: false, code: hold.expiresAt > new Date() ? "UPLOAD_NOT_READY" : "UPLOAD_EXPIRED" };
  }
  const url = new URL(blob.url);
  if (blob.pathname !== pathname || !matchesDirectStudioLibraryBlobUrl(url, pathname)) {
    return { ok: false, code: "STORE_FAILED" };
  }
  const active = hold.status === "HELD" && hold.expiresAt > new Date();
  const valid = active && Number.isSafeInteger(blob.size) && blob.size >= 12 && blob.size <= STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES &&
    BigInt(blob.size) === hold.bytes && blob.contentType === STUDIO_LIBRARY_DIRECT_MP4_MIME &&
    await readMp4Magic(blob, token);

  // Serialize with quota reservation and other finalizers. A saved asset, quota
  // charge and consumed hold must become visible in the same transaction.
  return prisma.$transaction(async (tx): Promise<FinalizeResult> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ownerId}))`;
    const prior = await tx.studioLibraryAsset.findFirst({ where: identity });
    if (prior) return { ok: true, asset: prior, reused: true };
    const current = await tx.studioStorageReservation.findFirst({ where: { id: uploadId, userId: ownerId } });
    if (!current || current.status === "COMMITTED") return { ok: false, code: "UPLOAD_EXPIRED" };
    const stillActive = current.status === "HELD" && current.expiresAt > new Date() && current.bytes === hold.bytes;
    if (!stillActive || !valid) {
      // Conditional deletion cannot remove a replacement or an already saved asset.
      await del(pathname, { token, ifMatch: blob.etag }).catch((error: unknown) => {
        if (!(error instanceof BlobNotFoundError)) throw error;
      });
      if (stillActive) {
        await tx.studioStorageReservation.update({ where: { id: uploadId }, data: { status: "REJECTED" } });
      }
      return { ok: false, code: stillActive || current.status === "REJECTED" ? "INVALID_FILE" : "UPLOAD_EXPIRED" };
    }

    const plan = planMediaAnalysis(sourceId);
    const asset = await tx.studioLibraryAsset.create({
      data: {
        ...identity,
        title: input.fileName.slice(0, -4).trim().slice(0, 120) || "Video",
        family: "video",
        category: "video",
        origin: "uploaded",
        backingStore: "blob_manifest",
        mimeType: STUDIO_LIBRARY_DIRECT_MP4_MIME,
        previewUrl: url.href,
        downloadUrl: url.href,
        metadataJson: {
          media: {
            bytes: blob.size,
            playback: "likely",
            technicalStatus: "not_run",
            semanticStatus: plan.semanticStatus,
            analysisKey: plan.reuseKey,
          },
        },
      },
    });
    await tx.studioStorageObject.create({
      data: { userId: ownerId, storageKey: pathname, bytes: current.bytes, measuredAt: new Date(), temporary: false },
    });
    await tx.studioStorageReservation.update({ where: { id: uploadId }, data: { status: "COMMITTED" } });
    return { ok: true, asset, reused: false };
  });
}
