import { randomUUID } from "node:crypto";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import {
  directStudioLibraryMp4Path,
  isStudioLibraryMp4Name,
  STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES,
  STUDIO_LIBRARY_DIRECT_MP4_MIME,
} from "@/lib/studio-library-upload-contract";
import { getPrivateBlobReadWriteToken } from "@/lib/vercel-blob-config";
import { requireActiveUser } from "@/server/auth/permissions";
import { reserveUserStorage } from "@/server/studio-account/studio-storage-enforcement";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import {
  DIRECT_UPLOAD_FINALIZE_WINDOW_MS,
  DIRECT_UPLOAD_RESERVATION_MS,
  finalizeStudioLibraryDirectUpload,
  findDirectUploadHold,
} from "@/server/studio/studio-library-direct-upload";

export const runtime = "nodejs";

function failure(status: number, code: string, messageNl: string) {
  return NextResponse.json({ code, messageNl }, { status });
}

function badRequest() {
  return failure(400, "INVALID_REQUEST", "De uploadopdracht is ongeldig.");
}

function expired() {
  return failure(409, "UPLOAD_EXPIRED", "Deze upload is niet meer geldig. Start de upload opnieuw.");
}

function storageFailure() {
  return failure(503, "STORE_FAILED", "De privéopslag is tijdelijk niet beschikbaar. Probeer het opnieuw.");
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

async function onCompleted(tokenPayload: string | null | undefined, pathname: string, token: string) {
  const data = record(tokenPayload ? JSON.parse(tokenPayload) : null);
  if (!data || typeof data.ownerId !== "string" || typeof data.uploadId !== "string" ||
      !isStudioLibraryMp4Name(data.fileName) || !pathname || directStudioLibraryMp4Path(data.ownerId, data.uploadId) !== pathname) {
    throw new Error("Unrecognized Studio upload");
  }
  const outcome = await finalizeStudioLibraryDirectUpload({
    ownerId: data.ownerId, uploadId: data.uploadId, fileName: data.fileName, token,
  });
  if (!outcome.ok && (outcome.code === "STORE_FAILED" || outcome.code === "UPLOAD_NOT_READY")) {
    throw new Error("Studio upload not finalized");
  }
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return badRequest();
  const parsed: unknown = await request.json().catch(() => null);
  const body = record(parsed);
  if (!body) return badRequest();

  if (body.type === "blob.upload-completed") {
    const token = getPrivateBlobReadWriteToken();
    if (!token) return storageFailure();
    let verified = false;
    try {
      // Vercel callbacks have no user cookie. handleUpload verifies the private
      // store signature before trusting the server-generated owner payload.
      const reply = await handleUpload({
        body: parsed as HandleUploadBody,
        request,
        token,
        onBeforeGenerateToken: async () => { throw new Error("Unexpected token request"); },
        onUploadCompleted: async ({ blob, tokenPayload }) => {
          verified = true;
          await onCompleted(tokenPayload, blob.pathname, token);
        },
      });
      return NextResponse.json(reply);
    } catch {
      return verified ? storageFailure() : failure(403, "FORBIDDEN", "Deze uploadmelding is niet geautoriseerd.");
    }
  }

  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const token = getPrivateBlobReadWriteToken();
  if (!token) return storageFailure();

  try {
    if (body.op === "prepare") {
      if (!isStudioLibraryMp4Name(body.fileName)) {
        return failure(400, "UNSUPPORTED_TYPE", "Kies een MP4-bestand met een geldige naam.");
      }
      if (typeof body.size !== "number" || !Number.isSafeInteger(body.size) || body.size < 12) {
        return failure(400, "INVALID_FILE", "Dit is geen geldige MP4-video.");
      }
      if (body.size > STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES) {
        return failure(413, "FILE_TOO_LARGE", "Deze MP4 is groter dan 64 MiB.");
      }
      const uploadId = `lc${randomUUID().replaceAll("-", "")}`;
      const pathname = directStudioLibraryMp4Path(user.id, uploadId);
      if (!pathname) return failure(403, "FORBIDDEN", "Je kunt deze upload niet starten.");
      const hold = await reserveUserStorage(user.id, body.size, DIRECT_UPLOAD_RESERVATION_MS, uploadId);
      if (!hold.ok) {
        const detail = await hold.response.json().catch(() => null);
        return detail?.code === "STORAGE_SIZE_UNRESOLVED"
          ? failure(413, detail.code, "De grootte van een eerder bestand is nog niet bekend. Er is niets bij gekomen.")
          : failure(413, "STORAGE_QUOTA_EXCEEDED", "Je opslag is vol.");
      }
      return NextResponse.json({ uploadId, pathname }, { status: 201 });
    }

    if (body.type === "blob.generate-client-token") {
      const payload = record(body.payload);
      if (!payload || !isStudioLibraryMp4Name(payload.clientPayload) || payload.multipart !== true || typeof payload.pathname !== "string") {
        return badRequest();
      }
      const uploadId = payload.pathname.split("/").at(-1)?.slice(0, -4) ?? "";
      const expectedPath = directStudioLibraryMp4Path(user.id, uploadId);
      if (!expectedPath || payload.pathname !== expectedPath) return expired();
      const hold = await findDirectUploadHold(user.id, uploadId);
      const validUntil = (hold?.expiresAt.getTime() ?? 0) - DIRECT_UPLOAD_FINALIZE_WINDOW_MS;
      if (!hold || hold.status !== "HELD" || validUntil <= Date.now() ||
          hold.bytes < BigInt(12) || hold.bytes > BigInt(STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES)) return expired();

      const reply = await handleUpload({
        body: parsed as HandleUploadBody,
        request,
        token,
        onBeforeGenerateToken: async () => ({
          allowedContentTypes: [STUDIO_LIBRARY_DIRECT_MP4_MIME],
          maximumSizeInBytes: Number(hold.bytes),
          addRandomSuffix: false,
          allowOverwrite: false,
          validUntil,
          tokenPayload: JSON.stringify({ ownerId: user.id, uploadId, fileName: payload.clientPayload }),
        }),
        onUploadCompleted: async ({ blob, tokenPayload }) => onCompleted(tokenPayload, blob.pathname, token),
      });
      return NextResponse.json(reply);
    }

    if (body.op === "complete") {
      if (typeof body.uploadId !== "string" || !isStudioLibraryMp4Name(body.fileName)) return badRequest();
      const outcome = await finalizeStudioLibraryDirectUpload({
        ownerId: user.id, uploadId: body.uploadId, fileName: body.fileName, token,
      });
      if (!outcome.ok) {
        if (outcome.code === "UPLOAD_EXPIRED") return expired();
        if (outcome.code === "UPLOAD_NOT_READY") {
          return failure(409, outcome.code, "De upload is nog niet compleet. Probeer het opnieuw.");
        }
        if (outcome.code === "INVALID_FILE") {
          return failure(400, outcome.code, "De video is geen geldige MP4 of de bestandsgrootte klopt niet.");
        }
        return storageFailure();
      }
      return NextResponse.json({ asset: serializeLibraryAsset(outcome.asset), reused: outcome.reused }, {
        status: outcome.reused ? 200 : 201,
      });
    }
    return badRequest();
  } catch {
    return storageFailure();
  }
}
