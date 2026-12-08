import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  combineStorageRecords,
  evaluateStudioStorageQuota,
  isTemporaryStorageKey,
  type StorageByteRecord,
  type StorageQuotaDecision,
} from "@/lib/studio-storage-quota";
import { readUserUploadLibraryManifest } from "@/server/studio/studio-user-upload-library-blob";

const RESERVATION_TTL_MS = 15 * 60 * 1000;
const MEASURE_LIMIT = 8;

function keyFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    return url.trim();
  }
}

async function measurePublicBytes(url: string): Promise<number | null> {
  const response = await fetch(url, { method: "HEAD" });
  if (!response.ok) return null;
  const length = Number(response.headers.get("content-length"));
  return Number.isFinite(length) && length > 0 ? Math.floor(length) : null;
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
      select: { storageKey: true, bytes: true, temporary: true },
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
    records.push({
      storageKey: object.storageKey,
      bytes: object.bytes == null ? null : Number(object.bytes),
      temporary: object.temporary,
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
    combined.set(key, {
      ...previous,
      bytes: previous.bytes ?? record.bytes,
      measureUrl: previous.measureUrl || record.measureUrl,
    });
  }
  let measured = 0;
  for (const record of combined.values()) {
    if (measured >= limit || (record.bytes != null && record.bytes > 0)) continue;
    const url = record.measureUrl?.startsWith("http") ? record.measureUrl : null;
    if (!url) continue;
    const bytes = await measurePublicBytes(url).catch(() => null);
    if (bytes == null) continue;
    await prisma.studioStorageObject.upsert({
      where: { userId_storageKey: { userId, storageKey: record.storageKey } },
      update: { bytes: BigInt(bytes), measuredAt: new Date(), temporary: false },
      create: {
        userId,
        storageKey: record.storageKey,
        bytes: BigInt(bytes),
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
  const combined = combineStorageRecords(records);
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
  ttlMs = RESERVATION_TTL_MS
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
    const combined = combineStorageRecords(records);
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

export async function releaseUserStorage(userId: string, reservationId: string): Promise<void> {
  if (!reservationId) return;
  await prisma.studioStorageReservation.updateMany({
    where: { id: reservationId, userId, status: "HELD" },
    data: { status: "RELEASED" },
  });
}
