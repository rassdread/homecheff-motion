import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { evaluateStudioStorageQuota, type StorageQuotaDecision } from "@/lib/studio-storage-quota";
import { readUserUploadLibraryManifest } from "@/server/studio/studio-user-upload-library-blob";

/** Recorded permanent bytes. The same storage key is counted once. */
export async function sumRecordedUserStorageBytes(userId: string): Promise<number> {
  const [images, manifest] = await Promise.all([
    prisma.animationImage.findMany({
      where: { project: { ownerId: userId }, sizeBytes: { gt: 0 } },
      select: { sizeBytes: true, storageKey: true },
    }),
    readUserUploadLibraryManifest(userId),
  ]);
  const counted = new Set<string>();
  let total = 0;
  for (const upload of manifest.uploads) {
    const bytes = upload.sizeBytes ?? 0;
    if (bytes <= 0 || !upload.storageKey || counted.has(upload.storageKey)) continue;
    counted.add(upload.storageKey);
    total += bytes;
  }
  for (const image of images) {
    const key = image.storageKey?.trim();
    if (key && counted.has(key)) continue;
    if (key) counted.add(key);
    total += image.sizeBytes ?? 0;
  }
  return total;
}

export async function decideUserStorageQuota(
  userId: string,
  additionalBytes: number
): Promise<StorageQuotaDecision> {
  const account = await prisma.studioAccount.findUnique({
    where: { userId },
    select: { studioPlan: true },
  });
  const usedBytes = await sumRecordedUserStorageBytes(userId);
  return evaluateStudioStorageQuota({
    planId: account?.studioPlan ?? "free",
    usedBytes,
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
    {
      error: "Storage limit reached",
      code: decision.code,
      storage: decision,
    },
    { status: 413 }
  );
}
