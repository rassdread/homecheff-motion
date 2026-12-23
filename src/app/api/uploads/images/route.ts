import { isPrivateBlobConfigured, uploadCustomerMediaBlob } from "@/lib/vercel-blob-config";
import { NextResponse } from "next/server";
import sharp from "sharp";
import {
  buildImageUploadErrorBody,
  classifyImageUploadFailure,
  createImageUploadRequestId,
  logInstantImages,
  logInstantImagesError,
} from "@/lib/instant-image-upload-errors";
import { BLOB_IMAGE_THUMB_MAX_BYTES, getMaxWorkingImageBytesForUploadRole } from "@/lib/media-export-constants";
import type { UploadImageResponse } from "@/types/animation-api";
import type { UserLibraryUploadAssetType } from "@/types/studio-user-upload-library";
import { requireActiveUser } from "@/server/auth/permissions";
import { commitUserStorage, releaseUserStorage, reserveUserStorage } from "@/server/studio-account/studio-storage-enforcement";
import { listUserLibraryUploads, registerUserLibraryUpload } from "@/server/studio/studio-user-upload-library-blob";
import { customerUploadMediaUrl } from "@/lib/studio-media-classification";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function extensionFromMimeType(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/png") return "png";
  return "webp";
}

function uploadErrorResponse(
  requestId: string,
  code: ReturnType<typeof classifyImageUploadFailure>["code"],
  httpStatus: number,
  logMessage: string,
  extra?: Record<string, unknown>
) {
  logInstantImagesError(requestId, code, logMessage, extra);
  return NextResponse.json(buildImageUploadErrorBody({ code, requestId }), { status: httpStatus });
}

export async function POST(request: Request) {
  const requestId = createImageUploadRequestId();
  logInstantImages("start", requestId);
  let storageHold: Awaited<ReturnType<typeof reserveUserStorage>> | null = null;
  let storageUserId = "";

  try {
    const user = await requireActiveUser();
    if (user instanceof NextResponse) {
      return user;
    }

    if (!isPrivateBlobConfigured()) {
      return uploadErrorResponse(
        requestId,
        "BLOB_UPLOAD_FAILED",
        503,
        "PRIVATE_BLOB_READ_WRITE_TOKEN is not configured."
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch (error) {
      const classified = classifyImageUploadFailure(error);
      return uploadErrorResponse(requestId, classified.code, classified.httpStatus, classified.logMessage, {
        phase: "formData",
      });
    }

    const workingImage = formData.get("workingImage");
    const thumbnailImage = formData.get("thumbnailImage");
    const originalFileName = formData.get("originalFileName");
    const mimeType = formData.get("mimeType");
    const sizeBytes = formData.get("sizeBytes");
    const clientUploadId = formData.get("clientUploadId");
    const originContextRaw = formData.get("originContext");
    const assetTypeRaw = formData.get("assetType");

    if (
      !(workingImage instanceof File) ||
      !(thumbnailImage instanceof File) ||
      typeof originalFileName !== "string" ||
      typeof mimeType !== "string" ||
      typeof sizeBytes !== "string" ||
      typeof clientUploadId !== "string"
    ) {
      return uploadErrorResponse(
        requestId,
        "IMAGE_UPLOAD_FAILED",
        400,
        "Missing required upload fields."
      );
    }

    const parsedSizeBytes = Number(sizeBytes);
    if (!Number.isFinite(parsedSizeBytes) || parsedSizeBytes <= 0) {
      return uploadErrorResponse(requestId, "IMAGE_UPLOAD_FAILED", 400, "Invalid sizeBytes value.");
    }

    if (!ALLOWED_TYPES.has(mimeType)) {
      return uploadErrorResponse(requestId, "IMAGE_UPLOAD_FAILED", 400, `Unsupported mime type: ${mimeType}`);
    }

    const maxWorking = getMaxWorkingImageBytesForUploadRole(user.role);

    logInstantImages("processing-start", requestId, {
      clientUploadId,
      mimeType,
      sizeBytes: parsedSizeBytes,
    });

    const [workingInputBuffer, thumbInputBuffer] = await Promise.all([
      Buffer.from(await workingImage.arrayBuffer()),
      Buffer.from(await thumbnailImage.arrayBuffer()),
    ]);

    const workingProcessed = await normalizeJpegUnderByteLimit(workingInputBuffer, {
      maxBytes: maxWorking,
      maxWidth: 1280,
      fallbackWidth: 1024,
    });
    const thumbProcessed = await normalizeJpegUnderByteLimit(thumbInputBuffer, {
      maxBytes: BLOB_IMAGE_THUMB_MAX_BYTES,
      maxWidth: 400,
      fallbackWidth: 320,
    });

    logInstantImages("processing-complete", requestId, {
      originalWorkingBytes: workingInputBuffer.length,
      processedWorkingBytes: workingProcessed.buffer.length,
      processedThumbBytes: thumbProcessed.buffer.length,
    });

    const extension = extensionFromMimeType("image/jpeg");
    const sanitizedFileBase = originalFileName
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "-")
      .slice(0, 40);
    const workingPath = `motion/${clientUploadId}/working-${sanitizedFileBase}.${extension}`;
    const thumbPath = `motion/${clientUploadId}/thumb-${sanitizedFileBase}.${extension}`;

    const incomingBytes = workingProcessed.buffer.length + thumbProcessed.buffer.length;
    storageUserId = user.id;
    storageHold = await reserveUserStorage(user.id, incomingBytes);
    if (!storageHold.ok) return storageHold.response;

    logInstantImages("blob-upload-start", requestId, { workingPath, thumbPath });

    const [workingBlob, thumbBlob] = await Promise.all([
      uploadCustomerMediaBlob({
        pathname: workingPath,
        body: workingProcessed.buffer,
        contentType: "image/jpeg",
        addRandomSuffix: false,
        context: { uploadTarget: workingPath, provider: "instant-image-upload", requestId },
      }),
      uploadCustomerMediaBlob({
        pathname: thumbPath,
        body: thumbProcessed.buffer,
        contentType: "image/jpeg",
        addRandomSuffix: false,
        context: { uploadTarget: thumbPath, provider: "instant-image-upload", requestId },
      }),
    ]);

    logInstantImages("blob-upload-complete", requestId, {
      workingPath: workingBlob.pathname,
      thumbPath: thumbBlob.pathname,
    });

    const allowedAssetTypes = new Set<UserLibraryUploadAssetType>([
      "reference_image",
      "source_image",
      "character_image",
      "prop_image",
      "location_image",
    ]);
    const assetType =
      typeof assetTypeRaw === "string" && allowedAssetTypes.has(assetTypeRaw as UserLibraryUploadAssetType)
        ? (assetTypeRaw as UserLibraryUploadAssetType)
        : "reference_image";
    const originContext =
      typeof originContextRaw === "string" && originContextRaw.trim()
        ? originContextRaw.trim().slice(0, 80)
        : undefined;

    let uploadRecord: Awaited<ReturnType<typeof registerUserLibraryUpload>> | null = null;
    try {
      uploadRecord = await registerUserLibraryUpload({
        ownerId: user.id,
        assetType,
        mimeType: "image/jpeg",
        fileName: originalFileName,
        storageKey: workingBlob.pathname,
        sizeBytes: incomingBytes,
        publicUrl: workingBlob.url,
        thumbnailUrl: thumbBlob.url,
        originContext,
      });
    } catch (registerError) {
      logInstantImages("upload-library-register-failed", requestId, {
        message: registerError instanceof Error ? registerError.message : String(registerError),
      });
      uploadRecord =
        (await listUserLibraryUploads(user.id)).find((item) => item.storageKey === workingBlob.pathname) ?? null;
    }

    if (!uploadRecord) {
      return NextResponse.json({ error: "Upload kon niet worden afgeleverd." }, { status: 500 });
    }

    const response: UploadImageResponse = {
      workingImageUrl: customerUploadMediaUrl(uploadRecord.id, "image"),
      thumbnailUrl: customerUploadMediaUrl(uploadRecord.id, "thumb"),
      workingStorageKey: workingBlob.pathname,
      thumbnailStorageKey: thumbBlob.pathname,
    };

    await commitUserStorage({
      userId: user.id,
      reservationId: storageHold.ok ? storageHold.reservationId : "",
      actualBytes: incomingBytes,
      storageKey: workingPath,
    });
    logInstantImages("complete", requestId);
    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    if (storageHold?.ok && storageUserId) {
      await releaseUserStorage(storageUserId, storageHold.reservationId).catch(() => undefined);
    }
    const classified = classifyImageUploadFailure(error);
    return uploadErrorResponse(requestId, classified.code, classified.httpStatus, classified.logMessage);
  }
}

type NormalizeOptions = {
  maxBytes: number;
  maxWidth: number;
  fallbackWidth: number;
};

async function normalizeJpegUnderByteLimit(
  inputBuffer: Buffer,
  options: NormalizeOptions
): Promise<{ buffer: Buffer; qualityUsed: number }> {
  let quality = 80;
  let output: Uint8Array = new Uint8Array(0);
  while (quality >= 40) {
    output = await sharp(inputBuffer)
      .rotate()
      .resize({ width: options.maxWidth, withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality, progressive: true, mozjpeg: true })
      .toBuffer();

    if (output.byteLength <= options.maxBytes) {
      return { buffer: Buffer.from(output), qualityUsed: quality };
    }
    quality -= 10;
  }

  quality = 80;
  while (quality >= 40) {
    output = await sharp(inputBuffer)
      .rotate()
      .resize({ width: options.fallbackWidth, withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality, progressive: true, mozjpeg: true })
      .toBuffer();

    if (output.byteLength <= options.maxBytes) {
      return { buffer: Buffer.from(output), qualityUsed: quality };
    }
    quality -= 10;
  }

  throw new Error("Image was too large. We automatically optimized it for you.");
}
