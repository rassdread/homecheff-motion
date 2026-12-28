/**
 * Authorized production memory for the signed-in customer.
 * Other customers' rows stay unread. Private media URLs stay out of this payload.
 */

import { prisma } from "@/lib/prisma";
import { characterPortraitConverted, characterVariantKind, ownedRealisticVariantReady } from "@/lib/studio-character-production-lock";
import { collectIdentityVariants, type CharacterIdentityGroup } from "@/lib/studio-character-identity-variants";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isHomeCheffSeriesOwnerEmail } from "@/lib/studio-homecheff-brand-voice";

export type DirectorMemorySnapshot = {
  characters: Array<{
    id: string;
    name: string;
    role: string;
    slug: string;
    voiceId: string | null;
    portraitConverted: boolean;
    description: string;
    visualKeywords: string;
    appearanceMemory: string;
    defaultClothing: string;
    createdAt: string;
  }>;
  identities: CharacterIdentityGroup[];
  voices: Array<{ id: string; title: string; voiceId: string | null }>;
  brands: Array<{ id: string; name: string }>;
  productions: Array<{ id: string; title: string | null; status: string; versions: number }>;
  isolated: true;
};

export async function loadDirectorMemory(ownerId: string): Promise<DirectorMemorySnapshot> {
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { email: true } });
  const characterWhere = isHomeCheffSeriesOwnerEmail(owner?.email)
    ? { OR: [{ ownerId }, { id: { in: [...HOMECHEFF_SERIES_CHARACTER_IDS] } }] }
    : { ownerId };
  const [characters, voices, brands, productions] = await Promise.all([
    prisma.studioCharacter.findMany({
      where: characterWhere,
      select: { id: true, name: true, role: true, slug: true, voiceProfile: true, description: true, visualKeywords: true, referenceImageUrl: true, appearanceMemory: true, defaultClothing: true, createdAt: true },
      orderBy: { name: "asc" },
      take: 80,
    }),
    prisma.studioLibraryAsset.findMany({
      where: { ownerId, family: "voice", status: "active" },
      select: { id: true, title: true },
      take: 40,
    }),
    prisma.studioBrandKit.findMany({
      where: { ownerId, status: "active", NOT: { name: { startsWith: "studio-" } } },
      select: { id: true, name: true },
      take: 20,
    }),
    prisma.animationProject.findMany({
      where: { ownerId },
      select: { id: true, title: true, status: true },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
  ]);
  const versions = await Promise.all(productions.map(async (project) => ({
    id: project.id,
    title: project.title,
    status: project.status,
    versions: await prisma.projectRenderVersion.count({ where: { projectId: project.id } }),
  })));
  const mapped = characters.map((character) => ({
      id: character.id,
      name: character.name,
      role: character.role,
      slug: character.slug,
      voiceId: character.voiceProfile?.replace(/^library:/, "").trim() || null,
      description: character.description ?? "",
      visualKeywords: character.visualKeywords ?? "",
      appearanceMemory: character.appearanceMemory ?? "",
      defaultClothing: character.defaultClothing ?? "",
      createdAt: character.createdAt.toISOString(),
      portraitConverted: ownedRealisticVariantReady({
        id: character.id,
        name: character.name,
        description: character.description,
        visualKeywords: character.visualKeywords,
        portraitConverted: characterPortraitConverted(character.description)
          || (characterVariantKind(character.name) === "realistic" && Boolean(character.referenceImageUrl) && !/wacht op betaalde goedkeuring/i.test(character.description ?? "")),
      }),
    }));
  return {
    characters: mapped,
    identities: collectIdentityVariants(mapped.map((character) => ({
      ...character,
      voiceProfile: character.voiceId,
      referenceImageUrl: "present",
    }))),
    voices: voices.map((voice) => ({
      id: voice.id,
      title: voice.title,
      voiceId: null,
    })),
    brands,
    productions: versions,
    isolated: true,
  };
}
