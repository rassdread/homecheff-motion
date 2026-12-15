import { readFile } from "node:fs/promises";
import path from "node:path";
import { localPublicPortraitPath, pronunciationPairs } from "@/lib/studio-2-character";
import { prisma } from "@/lib/prisma";

const MAX_PORTRAIT_BYTES = 8 * 1024 * 1024;

export type OwnedCharacterPortrait = {
  characterId: string;
  name: string;
  bytes: Buffer;
  voiceProfile: string;
  voiceNotes: string;
  pronunciations: Array<{ spoken: string; audible: string }>;
  referenceImageUrl: string;
  referenceNotes: string;
  appearanceMemory: string;
  defaultClothing: string;
};

/** Reads an owned character portrait from the local public folder. Does not fetch a remote host. */
export async function readOwnedCharacterPortrait(
  ownerId: string,
  characterId: string,
): Promise<OwnedCharacterPortrait | null> {
  const row = await prisma.studioCharacter.findFirst({
    where: { id: characterId, ownerId },
    select: {
      id: true,
      name: true,
      referenceImageUrl: true,
      voiceProfile: true,
      voiceNotes: true,
      referenceNotes: true,
      appearanceMemory: true,
      defaultClothing: true,
    },
  });
  if (!row) return null;
  const file = localPublicPortraitPath(row.referenceImageUrl, path.join(process.cwd(), "public"));
  if (!file) return null;
  try {
    const bytes = await readFile(file);
    if (bytes.length === 0 || bytes.length > MAX_PORTRAIT_BYTES) return null;
    return {
      characterId: row.id,
      name: row.name,
      bytes,
      voiceProfile: row.voiceProfile,
      voiceNotes: row.voiceNotes,
      pronunciations: pronunciationPairs(row.voiceNotes),
      referenceImageUrl: row.referenceImageUrl,
      referenceNotes: row.referenceNotes,
      appearanceMemory: row.appearanceMemory,
      defaultClothing: row.defaultClothing,
    };
  } catch {
    return null;
  }
}
