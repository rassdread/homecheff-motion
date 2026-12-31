/**
 * Matches an episode request to the signed-in customer's own library.
 * It does not read another customer's rows and it does not copy files.
 */

import { prisma } from "@/lib/prisma";
import { isSecondEpisodeRequest } from "@/lib/studio-2-episode-plan";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import type { ProposalReference } from "@/lib/studio-2-customer-proposal";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { namedLibraryCharacters, proposalCharactersFromLibrary } from "@/lib/studio-character-variant-selection";
import { musicWishFromMessages } from "@/lib/studio-music-intent";

export async function matchOwnedEpisodeLibrary(ownerId: string, text: string): Promise<ProposalReference[]> {
  const intent = readCustomerIntent(text);
  const sequel = isSecondEpisodeRequest(intent)
    || intent.parts.includes("episode_reuse")
    || /nieuwe aflevering|volgende aflevering|vervolg op|bestaande personages|dezelfde personages|alles uit eigen tuin/i.test(text);
  const branded = /huisstijl|logo|commercial|reclame|eigen stem|ondertitel/i.test(text);
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { email: true } });
  const characterWhere = isHomeCheffOwnerEmail(owner?.email)
    ? { OR: [{ ownerId }, { id: { in: [...HOMECHEFF_SERIES_CHARACTER_IDS] } }] }
    : { ownerId };
  const [characters, locations, assets] = await Promise.all([
    prisma.studioCharacter.findMany({ where: characterWhere, select: { id: true, name: true, slug: true, description: true } }),
    prisma.studioLocation.findMany({ where: { ownerId }, select: { id: true, name: true, slug: true } }),
    prisma.studioLibraryAsset.findMany({
      where: { ownerId, sourceKind: "local_steve_link" },
      select: { id: true, title: true, family: true },
    }),
  ]);
  const folded = text.toLocaleLowerCase("nl");
  const musicWish = musicWishFromMessages([text]);
  const named = namedLibraryCharacters(text, characters);
  const selected = proposalCharactersFromLibrary(text, characters);
  const fallback = /^(cheff|designer|rasta|sergio|tuin)$/;
  const references: ProposalReference[] = [];
  const chosen = selected.length > 0
    ? selected
    : sequel
      ? (named.length > 0 ? named : characters.filter((character) => fallback.test(character.slug)))
      : [];
  for (const character of chosen) {
    references.push({ kind: "character", id: character.id, name: character.name });
  }
  if (!sequel && !branded && chosen.length === 0) return [];
  if (sequel) {
    for (const location of locations) {
      if (location.slug === "tuin" && /tuin|garden/.test(folded)) references.push({ kind: "location", id: location.id, name: location.name });
    }
  }
  for (const asset of assets) {
    const title = asset.title.toLocaleLowerCase("nl");
    if ((asset.family === "music" || title.includes("reggae"))
      && !intent.parts.includes("remove_music")
      && musicWish !== "GENERATE_NEW_MUSIC"
      && (musicWish === "SELECT_LIBRARY_MUSIC" || (sequel && /muziek|reggae|music/.test(folded)))) references.push({ kind: "audio", id: asset.id, name: asset.title });
    else if (asset.family === "voice" && (/stem|voice/.test(folded) || sequel)) references.push({ kind: "audio", id: asset.id, name: asset.title });
    else if ((asset.family === "brand" || title.includes("logo")) && /logo|huisstijl|merk/.test(folded)) references.push({ kind: "brand", id: asset.id, name: asset.title });
  }
  return references;
}
