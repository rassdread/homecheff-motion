import { statSync } from "node:fs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  classifyRemoteStorageProbe,
  combineStorageRecords,
  evaluateStudioStorageQuota,
  isTemporaryStorageKey,
  type StorageByteRecord,
  type StorageQuotaDecision,
} from "@/lib/studio-storage-quota";
import { getBlobReadWriteToken, getPrivateBlobReadWriteToken, uploadCustomerMediaBlob } from "@/lib/vercel-blob-config";
import { head } from "@vercel/blob";
import { readUserUploadLibraryManifest } from "@/server/studio/studio-user-upload-library-blob";

const RESERVATION_TTL_MS = 15 * 60 * 1000;
const MEASURE_LIMIT = 8;

function withLocalFileBytes(records: StorageByteRecord[]): StorageByteRecord[] {
  return records.map((record) => {
    if (record.bytes != null && record.bytes > 0) return record;
    const key = record.storageKey.trim();
    if (!key.startsWith("/")) return record;
    try {
      const size = statSync(key).size;
      return size > 0 ? { ...record, bytes: size } : record;
    } catch {
      return record;
    }
  });
}

function keyFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    return url.trim();
  }
}

type MeasuredBytes = { kind: "bytes"; bytes: number } | { kind: "absent" } | { kind: "unknown" };

async function measureAuthorizedBlob(urlOrKey: string): Promise<{
  blob: "bytes" | "absent" | "unknown";
  blobBytes: number | null;
}> {
  const tokens = [getPrivateBlobReadWriteToken(), getBlobReadWriteToken()].filter(
    (token): token is string => Boolean(token)
  );
  if (!tokens.length) return { blob: "unknown", blobBytes: null };
  let sawAbsent = false;
  for (const token of tokens) {
    try {
      const meta = await head(urlOrKey, { token });
      return meta.size > 0
        ? { blob: "bytes", blobBytes: meta.size }
        : { blob: "unknown", blobBytes: null };
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (
        message.includes("not found") ||
        message.includes("404") ||
        message.includes("does not exist") ||
        message.includes("store not found")
      ) {
        sawAbsent = true;
        continue;
      }
    }
  }
  return sawAbsent ? { blob: "absent", blobBytes: null } : { blob: "unknown", blobBytes: null };
}

async function measurePublicBytes(url: string): Promise<MeasuredBytes> {
  let httpStatus: number | null = null;
  let contentLength: number | null = null;
  try {
    const response = await fetch(url, { method: "HEAD" });
    httpStatus = response.status;
    const length = Number(response.headers.get("content-length"));
    contentLength = Number.isFinite(length) && length > 0 ? Math.floor(length) : null;
  } catch {
    httpStatus = null;
  }
  const blob = await measureAuthorizedBlob(url);
  return classifyRemoteStorageProbe({
    httpStatus,
    contentLength,
    blob: blob.blob,
    blobBytes: blob.blobBytes,
  });
}

async function collectStorageRecords(userId: string): Promise<StorageByteRecord[]> {
  const [images, transitions, exports, languages, renders, objects, manifest] = await Promise.all([
    prisma.animationImage.findMany({
      where: { project: { ownerId: userId } },
      select: { storageKey: true, previewUrl: true, sizeBytes: true },
    }),
    prisma.animationTransition.findMany({
      where: { project: { ownerId: userId }, outputVideoUrl: { not: null } },
      select: { outputVideoUrl: true },
    }),
    prisma.animationExport.findMany({
      where: { project: { ownerId: userId }, outputVideoUrl: { not: null } },
      select: { outputVideoUrl: true },
    }),
    prisma.videoLanguageExport.findMany({
      where: { project: { ownerId: userId }, outputVideoUrl: { not: null } },
      select: { outputVideoUrl: true },
    }),
    prisma.projectRenderVersion.findMany({
      where: { project: { ownerId: userId } },
      select: { finalVideoUrl: true, cleanVideoUrl: true },
    }),
    prisma.studioStorageObject.findMany({
      where: { userId },
      select: { storageKey: true, bytes: true, temporary: true, measuredAt: true },
    }),
    readUserUploadLibraryManifest(userId),
  ]);

  const records: StorageByteRecord[] = [];
  for (const image of images) {
    const storageKey = image.storageKey?.trim() || (image.previewUrl ? keyFromUrl(image.previewUrl) : "");
    if (!storageKey) continue;
    records.push({
      storageKey,
      bytes: image.sizeBytes != null && image.sizeBytes > 0 ? image.sizeBytes : null,
      measureUrl: image.previewUrl,
    });
  }
  for (const row of [...transitions, ...exports, ...languages]) {
    if (!row.outputVideoUrl) continue;
    records.push({
      storageKey: keyFromUrl(row.outputVideoUrl),
      bytes: null,
      measureUrl: row.outputVideoUrl,
    });
  }
  for (const render of renders) {
    for (const url of [render.finalVideoUrl, render.cleanVideoUrl]) {
      if (!url) continue;
      records.push({ storageKey: keyFromUrl(url), bytes: null, measureUrl: url });
    }
  }
  for (const object of objects) {
    const bytes = object.bytes == null ? null : Number(object.bytes);
    records.push({
      storageKey: object.storageKey,
      bytes,
      temporary: object.temporary,
      confirmedAbsent: object.measuredAt != null && bytes == null,
    });
  }
  for (const upload of manifest.uploads) {
    if (!upload.storageKey) continue;
    records.push({
      storageKey: upload.storageKey,
      bytes: upload.sizeBytes != null && upload.sizeBytes > 0 ? upload.sizeBytes : null,
    });
  }
  return records;
}

async function ensureAccountRow(userId: string): Promise<void> {
  await prisma.studioAccount.upsert({
    where: { userId },
    update: {},
    create: { userId, accountType: "free", studioPlan: "free" },
  });
}

/** Idempotent. Resolves a bounded number of missing sizes from public blob metadata. */
export async function measureUnresolvedStorage(userId: string, limit = MEASURE_LIMIT): Promise<number> {
  await ensureAccountRow(userId);
  const records = await collectStorageRecords(userId);
  const combined = new Map<string, StorageByteRecord>();
  for (const record of records) {
    const key = record.storageKey.trim();
    if (!key || isTemporaryStorageKey(key)) continue;
    const previous = combined.get(key);
    if (!previous) {
      combined.set(key, record);
      continue;
    }
    const bytes = previous.bytes ?? record.bytes;
    combined.set(key, {
      ...previous,
      bytes,
      measureUrl: previous.measureUrl || record.measureUrl,
      confirmedAbsent: bytes == null && (previous.confirmedAbsent === true || record.confirmedAbsent === true),
    });
  }
  let measured = 0;
  for (const record of combined.values()) {
    if (measured >= limit || (record.bytes != null && record.bytes > 0) || record.confirmedAbsent) continue;
    const url = record.measureUrl?.startsWith("http") ? record.measureUrl : null;
    if (!url) continue;
    const result = await measurePublicBytes(url).catch(() => ({ kind: "unknown" as const }));
    if (result.kind === "unknown") continue;
    await prisma.studioStorageObject.upsert({
      where: { userId_storageKey: { userId, storageKey: record.storageKey } },
      update: {
        bytes: result.kind === "bytes" ? BigInt(result.bytes) : null,
        measuredAt: new Date(),
        temporary: false,
      },
      create: {
        userId,
        storageKey: record.storageKey,
        bytes: result.kind === "bytes" ? BigInt(result.bytes) : null,
        temporary: false,
        measuredAt: new Date(),
      },
    });
    measured += 1;
  }
  return measured;
}

export async function sumRecordedUserStorageBytes(userId: string): Promise<number> {
  const usage = await loadUserStorageUsage(userId);
  return usage.permanentBytes + usage.reservedBytes;
}

export async function loadUserStorageUsage(userId: string): Promise<{
  permanentBytes: number;
  reservedBytes: number;
  unresolvedCount: number;
  planId: string;
}> {
  const [records, held, account] = await Promise.all([
    collectStorageRecords(userId),
    prisma.studioStorageReservation.aggregate({
      where: { userId, status: "HELD", expiresAt: { gt: new Date() } },
      _sum: { bytes: true },
    }),
    prisma.studioAccount.findUnique({ where: { userId }, select: { studioPlan: true } }),
  ]);
  const combined = combineStorageRecords(withLocalFileBytes(records));
  return {
    permanentBytes: combined.permanentBytes,
    reservedBytes: held._sum.bytes == null ? 0 : Number(held._sum.bytes),
    unresolvedCount: combined.unresolvedCount,
    planId: account?.studioPlan ?? "free",
  };
}

export async function decideUserStorageQuota(
  userId: string,
  additionalBytes: number
): Promise<StorageQuotaDecision> {
  if (additionalBytes > 0) {
    await measureUnresolvedStorage(userId).catch(() => 0);
  }
  const usage = await loadUserStorageUsage(userId);
  return evaluateStudioStorageQuota({
    planId: usage.planId,
    usedBytes: usage.permanentBytes,
    reservedBytes: usage.reservedBytes,
    unresolvedCount: usage.unresolvedCount,
    additionalBytes,
  });
}

export async function storageQuotaBlockedResponse(
  userId: string,
  additionalBytes: number
): Promise<NextResponse | null> {
  const decision = await decideUserStorageQuota(userId, additionalBytes);
  if (decision.allowed) return null;
  return NextResponse.json(
    { error: "Storage limit reached", code: decision.code, storage: decision },
    { status: 413 }
  );
}

export async function reserveUserStorage(
  userId: string,
  bytes: number,
  ttlMs = RESERVATION_TTL_MS,
  /** Optional server-generated ID for an upload namespace bound to this hold. */
  reservationId?: string
): Promise<{ ok: true; reservationId: string } | { ok: false; response: NextResponse }> {
  const requested = Math.max(0, Math.floor(bytes));
  if (requested === 0) return { ok: true, reservationId: "" };
  await ensureAccountRow(userId);
  await measureUnresolvedStorage(userId).catch(() => 0);
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    await tx.studioStorageReservation.updateMany({
      where: { userId, status: "HELD", expiresAt: { lte: new Date() } },
      data: { status: "EXPIRED" },
    });
    const [records, held, account] = await Promise.all([
      collectStorageRecords(userId),
      tx.studioStorageReservation.aggregate({
        where: { userId, status: "HELD", expiresAt: { gt: new Date() } },
        _sum: { bytes: true },
      }),
      tx.studioAccount.findUnique({ where: { userId }, select: { studioPlan: true } }),
    ]);
    const combined = combineStorageRecords(withLocalFileBytes(records));
    const decision = evaluateStudioStorageQuota({
      planId: account?.studioPlan ?? "free",
      usedBytes: combined.permanentBytes,
      reservedBytes: held._sum.bytes == null ? 0 : Number(held._sum.bytes),
      unresolvedCount: combined.unresolvedCount,
      additionalBytes: requested,
    });
    if (!decision.allowed) return { ok: false as const, decision };
    const row = await tx.studioStorageReservation.create({
      data: {
        id: reservationId,
        userId,
        bytes: BigInt(requested),
        status: "HELD",
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });
    return { ok: true as const, reservationId: row.id };
  });
  if (!created.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Storage limit reached", code: created.decision.code, storage: created.decision },
        { status: 413 }
      ),
    };
  }
  return { ok: true, reservationId: created.reservationId };
}

export async function commitUserStorage(input: {
  userId: string;
  reservationId: string;
  actualBytes: number;
  storageKey: string;
}): Promise<void> {
  if (!input.reservationId) return;
  const actual = Math.max(0, Math.floor(input.actualBytes));
  const temporary = isTemporaryStorageKey(input.storageKey);
  await prisma.$transaction(async (tx) => {
    await tx.studioStorageReservation.updateMany({
      where: { id: input.reservationId, userId: input.userId, status: "HELD" },
      data: { status: "COMMITTED" },
    });
    if (!input.storageKey.trim() || temporary) return;
    await tx.studioStorageObject.upsert({
      where: { userId_storageKey: { userId: input.userId, storageKey: input.storageKey } },
      update: { bytes: BigInt(actual), measuredAt: new Date(), temporary: false },
      create: {
        userId: input.userId,
        storageKey: input.storageKey,
        bytes: BigInt(actual),
        temporary: false,
        measuredAt: new Date(),
      },
    });
  });
}

export class StorageQuotaExceededError extends Error {
  readonly code = "STORAGE_QUOTA_EXCEEDED";
  constructor() {
    super("STORAGE_QUOTA_EXCEEDED");
    this.name = "StorageQuotaExceededError";
  }
}

function byteLengthOf(body: Buffer | Uint8Array | Blob | ArrayBuffer | string): number {
  if (typeof body === "string") return Buffer.byteLength(body);
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (body instanceof Uint8Array) return body.byteLength;
  return body.size;
}

/** Reserve the real byte size, store, then commit. A failed reserve stores nothing. */
export async function persistQuotaCheckedBlob(
  userId: string,
  params: Parameters<typeof uploadCustomerMediaBlob>[0]
): Promise<{ url: string; pathname: string }> {
  const bytes = byteLengthOf(params.body);
  const hold = await reserveUserStorage(userId, bytes);
  if (!hold.ok) throw new StorageQuotaExceededError();
  try {
    const uploaded = await uploadCustomerMediaBlob(params);
    await commitUserStorage({
      userId,
      reservationId: hold.reservationId,
      actualBytes: bytes,
      storageKey: uploaded.pathname,
    });
    return uploaded;
  } catch (error) {
    await releaseUserStorage(userId, hold.reservationId);
    throw error;
  }
}

/** Project media is charged to the project owner. Missing owner stores nothing. */
export async function persistProjectQuotaBlob(
  projectId: string,
  params: Parameters<typeof uploadCustomerMediaBlob>[0]
): Promise<{ url: string; pathname: string }> {
  const project = await prisma.animationProject.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });
  if (!project?.ownerId) {
    throw new Error("STORAGE_OWNER_REQUIRED");
  }
  return persistQuotaCheckedBlob(project.ownerId, params);
}

export async function releaseUserStorage(userId: string, reservationId: string): Promise<void> {
  if (!reservationId) return;
  await prisma.studioStorageReservation.updateMany({
    where: { id: reservationId, userId, status: "HELD" },
    data: { status: "RELEASED" },
  });
}
