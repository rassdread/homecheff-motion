/**
 * Persist series identity in the existing brand-kit table.
 * No schema migration. Existing customer projects stay untouched.
 */

import { prisma } from "@/lib/prisma";
import { homecheffSeriesIdentity } from "@/lib/studio-series-identity";
import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { parseSeriesLibrary, seriesLibraryFromIdentity, type SeriesLibraryRecord } from "@/lib/studio-series-library";

function kitName(seriesId: string): string {
  return `series-library:${seriesId}`;
}

export async function loadSeriesLibrary(ownerId: string, seriesId: string): Promise<SeriesLibraryRecord | null> {
  const row = await prisma.studioBrandKit.findFirst({
    where: { ownerId, name: kitName(seriesId), status: "active" },
    select: { kitJson: true },
  });
  return parseSeriesLibrary(row?.kitJson);
}

export async function saveSeriesLibrary(record: SeriesLibraryRecord): Promise<SeriesLibraryRecord> {
  const existing = await prisma.studioBrandKit.findFirst({
    where: { ownerId: record.ownerId, name: kitName(record.seriesId) },
    select: { id: true },
  });
  const kitJson = { ...record, updatedAt: new Date().toISOString() };
  if (existing) {
    await prisma.studioBrandKit.update({
      where: { id: existing.id },
      data: { kitJson, status: "active", archivedAt: null },
    });
  } else {
    await prisma.studioBrandKit.create({
      data: {
        ownerId: record.ownerId,
        name: kitName(record.seriesId),
        description: "Permanent series identity",
        kitJson,
      },
    });
  }
  return kitJson;
}

export async function loadOrSeedSeriesLibrary(input: {
  ownerId: string;
  email: string | null;
}): Promise<SeriesLibraryRecord> {
  const seriesId = isHomeCheffOwnerEmail(input.email) ? "homecheff-comedy-series" : `series-${input.ownerId}`;
  const stored = await loadSeriesLibrary(input.ownerId, seriesId);
  if (stored) return stored;
  const identity = isHomeCheffOwnerEmail(input.email)
    ? homecheffSeriesIdentity(input.ownerId)
    : { ...homecheffSeriesIdentity(input.ownerId), seriesId, title: "Serie", characters: [], approvedExampleVideoIds: [], finalPose: { enabled: false, characterIds: [], durationSeconds: 3, lookAtCamera: true, overlayBrandOnPose: true } };
  const seeded = seriesLibraryFromIdentity(
    isHomeCheffOwnerEmail(input.email) ? identity : { ...identity, characters: [] },
    isHomeCheffOwnerEmail(input.email) ? ["cmxuxfaxb0001dhqqz66jiq5v", "cmxuxflfu0005dhqq9e16he5i"] : [],
  );
  return saveSeriesLibrary(seeded);
}
