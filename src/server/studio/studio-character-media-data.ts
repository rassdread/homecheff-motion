/**
 * Resolve a stored Studio image to a data URL for one owner.
 * Customer media paths stay private and are never fetched without ownership.
 */

import { prisma } from "@/lib/prisma";
import { parseCharacterLooks } from "@/lib/studio-2-character";
import { isBlobStorageUrl } from "@/lib/studio-media-classification";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";

export async function storedImageDataUrl(ownerId: string, stored: string | null | undefined, seen = new Set<string>()): Promise<string | null> {
  const value = stored?.trim() ?? "";
  if (!value || seen.has(value)) return null;
  seen.add(value);
  if (value.startsWith("data:image/")) return value;
  const libraryId = value.match(/\/api\/studio\/library\/media\/([^/?#]+)/)?.[1];
  if (libraryId) {
    const asset = await getLibraryAssetForOwner(libraryId, ownerId);
    if (!asset) return null;
    return storedImageDataUrl(ownerId, asset.downloadUrl || asset.previewUrl, seen);
  }
  const lookMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=look&refId=([^&]+)/);
  if (lookMatch) {
    const characterId = decodeURIComponent(lookMatch[1] ?? "");
    const lookId = decodeURIComponent(lookMatch[2] ?? "");
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId, ownerId },
      select: { appearanceMemory: true },
    });
    const look = parseCharacterLooks(row?.appearanceMemory ?? "").looks.find((item) => item.id === lookId);
    return storedImageDataUrl(ownerId, look?.imageUrl || (look?.assetId ? `/api/studio/library/media/${look.assetId}` : null), seen);
  }
  const portraitMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=portrait/);
  if (portraitMatch) {
    const characterId = decodeURIComponent(portraitMatch[1] ?? "");
    const { customerOwnsLibraryReference } = await import("@/server/studio-library/library-selection-guard");
    if (!(await customerOwnsLibraryReference(ownerId, { kind: "character", id: characterId }))) return null;
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId },
      select: { referenceImageUrl: true },
    });
    return storedImageDataUrl(ownerId, row?.referenceImageUrl, seen);
  }
  if (value.startsWith("https://") && isBlobStorageUrl(value)) {
    const upstream = await fetchStudioBlob(value);
    if (!upstream.ok) return null;
    const bytes = Buffer.from(await upstream.arrayBuffer());
    const mime = upstream.headers.get("content-type") || "image/png";
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }
  return null;
}

export async function storedImageUrl(ownerId: string, stored: string | null | undefined, seen = new Set<string>()): Promise<string | null> {
  const value = stored?.trim() ?? "";
  if (!value || seen.has(value)) return null;
  seen.add(value);
  if (value.startsWith("https://") && isBlobStorageUrl(value)) return value;
  const libraryId = value.match(/\/api\/studio\/library\/media\/([^/?#]+)/)?.[1];
  if (libraryId) {
    const asset = await getLibraryAssetForOwner(libraryId, ownerId);
    if (!asset) return null;
    return storedImageUrl(ownerId, asset.downloadUrl || asset.previewUrl, seen);
  }
  const lookMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=look&refId=([^&]+)/);
  if (lookMatch) {
    const characterId = decodeURIComponent(lookMatch[1] ?? "");
    const lookId = decodeURIComponent(lookMatch[2] ?? "");
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId, ownerId },
      select: { appearanceMemory: true },
    });
    const look = parseCharacterLooks(row?.appearanceMemory ?? "").looks.find((item) => item.id === lookId);
    return storedImageUrl(ownerId, look?.imageUrl || (look?.assetId ? `/api/studio/library/media/${look.assetId}` : null), seen);
  }
  const portraitMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=portrait/);
  if (portraitMatch) {
    const characterId = decodeURIComponent(portraitMatch[1] ?? "");
    const { customerOwnsLibraryReference } = await import("@/server/studio-library/library-selection-guard");
    if (!(await customerOwnsLibraryReference(ownerId, { kind: "character", id: characterId }))) return null;
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId },
      select: { referenceImageUrl: true },
    });
    return storedImageUrl(ownerId, row?.referenceImageUrl, seen);
  }
  return value.startsWith("https://") ? value : null;
}

export async function storedImageStorageKey(ownerId: string, stored: string | null | undefined, seen = new Set<string>()): Promise<string | null> {
  const value = stored?.trim() ?? "";
  if (!value || seen.has(value)) return null;
  seen.add(value);
  const libraryId = value.match(/\/api\/studio\/library\/media\/([^/?#]+)/)?.[1];
  if (libraryId) {
    const asset = await getLibraryAssetForOwner(libraryId, ownerId);
    if (!asset) return null;
    if (asset.storageKey?.trim()) return asset.storageKey.trim();
    return storedImageStorageKey(ownerId, asset.downloadUrl || asset.previewUrl, seen);
  }
  const lookMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=look&refId=([^&]+)/);
  if (lookMatch) {
    const characterId = decodeURIComponent(lookMatch[1] ?? "");
    const lookId = decodeURIComponent(lookMatch[2] ?? "");
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId, ownerId },
      select: { appearanceMemory: true },
    });
    const look = parseCharacterLooks(row?.appearanceMemory ?? "").looks.find((item) => item.id === lookId);
    return storedImageStorageKey(ownerId, look?.imageUrl || (look?.assetId ? `/api/studio/library/media/${look.assetId}` : null), seen);
  }
  const portraitMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=portrait/);
  if (portraitMatch) {
    const characterId = decodeURIComponent(portraitMatch[1] ?? "");
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId, ownerId },
      select: { referenceStorageKey: true, referenceImageUrl: true },
    });
    if (row?.referenceStorageKey?.trim()) return row.referenceStorageKey.trim();
    return storedImageStorageKey(ownerId, row?.referenceImageUrl, seen);
  }
  if (value.startsWith("https://") && isBlobStorageUrl(value)) {
    try {
      const pathname = new URL(value).pathname.replace(/^\/+/, "");
      return pathname || null;
    } catch {
      return null;
    }
  }
  return null;
}
