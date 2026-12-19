/**
 * Plan storage caps use decimal GB, the same unit as the public plan cards.
 * Enterprise keeps its existing uncapped configuration.
 */

import { OFFICIAL_PLAN_STORAGE_GB, type OfficialStoragePlanId } from "@/lib/studio-subscription-storage";

export const DECIMAL_GB_BYTES = 1_000_000_000;

export type StorageQuotaCode = "ALLOWED" | "STORAGE_QUOTA_EXCEEDED" | "STORAGE_SIZE_UNRESOLVED";

export type StorageQuotaDecision = {
  allowed: boolean;
  code: StorageQuotaCode;
  limitBytes: number | null;
  usedBytes: number;
  additionalBytes: number;
  remainingBytes: number | null;
  percentUsed: number | null;
  unresolvedCount: number;
};

export function storageLimitBytesForPlan(planId: string): number | null {
  if (planId === "enterprise") return null;
  const known = OFFICIAL_PLAN_STORAGE_GB[planId as OfficialStoragePlanId];
  const gb = known ?? OFFICIAL_PLAN_STORAGE_GB.free;
  return gb * DECIMAL_GB_BYTES;
}

export function isTemporaryStorageKey(storageKey: string): boolean {
  return storageKey.startsWith("px4a-export/");
}

/** A playback address is not a stored file. The file is counted under its own key. */
export function isPlaybackRouteKey(storageKey: string): boolean {
  const key = storageKey.trim();
  return key.startsWith("/api/") || key.startsWith("api/");
}

/** Shared catalogs and Marketplace media are not a Studio user's quota. */
export function isOutsideStudioUserQuota(storageKey: string): boolean {
  const key = storageKey.trim();
  return (
    key.startsWith("marketplace-video/") ||
    key.startsWith("music/master/") ||
    key.startsWith("music/preview/") ||
    key.startsWith("studio/voice-previews/") ||
    key.startsWith("showcase/")
  );
}

/** Callers must choose. Omitting this used to skip the quota hold. */
export type StorageReservationIntent =
  | { kind: "none" }
  | { kind: "permanent"; bytes: number };

export function bytesForStorageIntent(intent: StorageReservationIntent): number {
  if (intent.kind === "none") return 0;
  if (!Number.isFinite(intent.bytes) || intent.bytes <= 0) {
    throw new Error("PERMANENT_STORAGE_BYTES_REQUIRED");
  }
  return Math.floor(intent.bytes);
}

/**
 * HTTP 403 is not proof a file is gone. Absence requires 404/410 or an
 * authorized blob lookup that reports the object is not in our bucket.
 */
export function classifyRemoteStorageProbe(input: {
  httpStatus: number | null;
  contentLength: number | null;
  blob: "bytes" | "absent" | "unknown";
  blobBytes?: number | null;
}): { kind: "bytes"; bytes: number } | { kind: "absent" } | { kind: "unknown" } {
  if (input.blob === "bytes" && input.blobBytes != null && input.blobBytes > 0) {
    return { kind: "bytes", bytes: Math.floor(input.blobBytes) };
  }
  if (input.httpStatus != null && input.httpStatus >= 200 && input.httpStatus < 300) {
    if (input.contentLength != null && input.contentLength > 0) {
      return { kind: "bytes", bytes: Math.floor(input.contentLength) };
    }
  }
  if (input.httpStatus === 404 || input.httpStatus === 410) {
    return { kind: "absent" };
  }
  if (input.blob === "absent") return { kind: "absent" };
  return { kind: "unknown" };
}

export type StorageByteRecord = {
  storageKey: string;
  bytes: number | null;
  temporary?: boolean;
  measureUrl?: string | null;
  /** The remote object was checked and is not stored. It is not counted as zero. */
  confirmedAbsent?: boolean;
};

/** Same physical key is counted once. A missing size stays unresolved and is not zero. */
export function combineStorageRecords(records: StorageByteRecord[]): {
  permanentBytes: number;
  unresolvedCount: number;
} {
  const byKey = new Map<string, StorageByteRecord>();
  for (const record of records) {
    const key = record.storageKey.trim();
    if (!key) continue;
    const previous = byKey.get(key);
    if (!previous) {
      byKey.set(key, record);
      continue;
    }
    const bytes =
      previous.bytes != null && record.bytes != null
        ? Math.max(previous.bytes, record.bytes)
        : previous.bytes ?? record.bytes;
    byKey.set(key, {
      storageKey: key,
      bytes,
      temporary: previous.temporary === true && record.temporary === true,
      confirmedAbsent: bytes == null && (previous.confirmedAbsent === true || record.confirmedAbsent === true),
    });
  }
  let permanentBytes = 0;
  let unresolvedCount = 0;
  for (const record of byKey.values()) {
    if (
      record.temporary ||
      isTemporaryStorageKey(record.storageKey) ||
      isPlaybackRouteKey(record.storageKey) ||
      isOutsideStudioUserQuota(record.storageKey)
    ) {
      continue;
    }
    if (record.bytes != null && record.bytes > 0) {
      permanentBytes += record.bytes;
      continue;
    }
    if (record.confirmedAbsent) continue;
    unresolvedCount += 1;
  }
  return { permanentBytes, unresolvedCount };
}

export function evaluateStudioStorageQuota(input: {
  planId: string;
  usedBytes: number;
  additionalBytes: number;
  reservedBytes?: number;
  unresolvedCount?: number;
}): StorageQuotaDecision {
  const reservedBytes = Math.max(0, Math.floor(input.reservedBytes ?? 0));
  const usedBytes = Math.max(0, Math.floor(input.usedBytes)) + reservedBytes;
  const additionalBytes = Math.max(0, Math.floor(input.additionalBytes));
  const unresolvedCount = Math.max(0, Math.floor(input.unresolvedCount ?? 0));
  const limitBytes = storageLimitBytesForPlan(input.planId);
  if (limitBytes == null) {
    return {
      allowed: true,
      code: "ALLOWED",
      limitBytes: null,
      usedBytes,
      additionalBytes,
      remainingBytes: null,
      percentUsed: null,
      unresolvedCount,
    };
  }
  const remainingBytes = Math.max(0, limitBytes - usedBytes);
  const percentUsed = limitBytes > 0 ? Math.round((usedBytes / limitBytes) * 1000) / 10 : 0;
  const sizeUnresolved = unresolvedCount > 0 && additionalBytes > 0;
  const overCap = additionalBytes > 0 && usedBytes + additionalBytes > limitBytes;
  const allowed = additionalBytes === 0 || (!sizeUnresolved && !overCap);
  const code: StorageQuotaCode = allowed
    ? "ALLOWED"
    : sizeUnresolved
      ? "STORAGE_SIZE_UNRESOLVED"
      : "STORAGE_QUOTA_EXCEEDED";
  return {
    allowed,
    code,
    limitBytes,
    usedBytes,
    additionalBytes,
    remainingBytes,
    percentUsed,
    unresolvedCount,
  };
}
