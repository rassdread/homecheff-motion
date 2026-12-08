/**
 * Plan storage caps use decimal GB, the same unit as the public plan cards.
 * Enterprise keeps its existing uncapped configuration.
 */

import { OFFICIAL_PLAN_STORAGE_GB, type OfficialStoragePlanId } from "@/lib/studio-subscription-storage";

export const DECIMAL_GB_BYTES = 1_000_000_000;

export type StorageQuotaCode = "ALLOWED" | "STORAGE_QUOTA_EXCEEDED";

export type StorageQuotaDecision = {
  allowed: boolean;
  code: StorageQuotaCode;
  limitBytes: number | null;
  usedBytes: number;
  additionalBytes: number;
  remainingBytes: number | null;
  percentUsed: number | null;
};

export function storageLimitBytesForPlan(planId: string): number | null {
  if (planId === "enterprise") return null;
  const known = OFFICIAL_PLAN_STORAGE_GB[planId as OfficialStoragePlanId];
  const gb = known ?? OFFICIAL_PLAN_STORAGE_GB.free;
  return gb * DECIMAL_GB_BYTES;
}

export function evaluateStudioStorageQuota(input: {
  planId: string;
  usedBytes: number;
  additionalBytes: number;
}): StorageQuotaDecision {
  const usedBytes = Math.max(0, Math.floor(input.usedBytes));
  const additionalBytes = Math.max(0, Math.floor(input.additionalBytes));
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
    };
  }
  const remainingBytes = Math.max(0, limitBytes - usedBytes);
  const percentUsed = limitBytes > 0 ? Math.round((usedBytes / limitBytes) * 1000) / 10 : 0;
  const allowed = additionalBytes === 0 || usedBytes + additionalBytes <= limitBytes;
  return {
    allowed,
    code: allowed ? "ALLOWED" : "STORAGE_QUOTA_EXCEEDED",
    limitBytes,
    usedBytes,
    additionalBytes,
    remainingBytes,
    percentUsed,
  };
}
