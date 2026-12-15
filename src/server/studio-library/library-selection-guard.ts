import { isMotionActionPresetId } from "@/lib/motion-action-presets";
import { prisma } from "@/lib/prisma";
import { isPersistedLibraryId, type LibraryItemKind } from "@/lib/studio-2-library";

export type LibrarySelectionRef = {
  kind: LibraryItemKind;
  id: string;
};

/** Owner check only. Does not copy the asset or reserve credit. */
export async function customerOwnsLibraryReference(ownerId: string, ref: LibrarySelectionRef): Promise<boolean> {
  const id = ref.id.trim();
  if (!isPersistedLibraryId(id)) return false;

  if (ref.kind === "character") {
    const row = await prisma.studioCharacter.findFirst({ where: { id, ownerId }, select: { id: true } });
    return Boolean(row);
  }
  if (ref.kind === "location") {
    const row = await prisma.studioLocation.findFirst({ where: { id, ownerId }, select: { id: true } });
    return Boolean(row);
  }
  if (ref.kind === "world") {
    const row = await prisma.studioWorldProfile.findFirst({ where: { id, ownerId }, select: { id: true } });
    return Boolean(row);
  }
  if (ref.kind === "prop") {
    const row = await prisma.studioProp.findFirst({ where: { id, ownerId }, select: { id: true } });
    return Boolean(row);
  }
  if (ref.kind === "brand") {
    const row = await prisma.studioBrandKit.findFirst({ where: { id, ownerId }, select: { id: true } });
    return Boolean(row);
  }
  if (ref.kind === "preset") {
    if (isMotionActionPresetId(id)) return true;
    const row = await prisma.studioPromptPreset.findFirst({ where: { id, ownerId }, select: { id: true } });
    return Boolean(row);
  }

  const asset = await prisma.studioLibraryAsset.findFirst({
    where: { id, ownerId, deletedAt: null },
    select: { family: true, mimeType: true },
  });
  if (!asset) return false;
  if (ref.kind === "image") return asset.family === "image" || asset.family === "upload";
  if (ref.kind === "video") return asset.family === "video";
  if (ref.kind === "audio") {
    return asset.family === "music" || asset.family === "voice" || asset.family === "sfx" || (asset.mimeType ?? "").startsWith("audio/");
  }
  return false;
}
