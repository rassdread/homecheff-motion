/**
 * Matches an episode request to the signed-in customer's own library.
 * It does not read another customer's rows and it does not copy files.
 */

import { prisma } from "@/lib/prisma";
import { isSecondEpisodeRequest } from "@/lib/studio-2-episode-plan";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import type { ProposalReference } from "@/lib/studio-2-customer-proposal";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";

export async function matchOwnedEpisodeLibrary(ownerId: string, text: string): Promise<ProposalReference[]> {
  const intent = readCustomerIntent(text);
  if (!isSecondEpisodeRequest(intent) && !/alles uit eigen tuin/i.test(text)) return [];
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { email: true } });
  const characterWhere = isHomeCheffOwnerEmail(owner?.email)
    ? { OR: [{ ownerId }, { id: { in: [...HOMECHEFF_SERIES_CHARACTER_IDS] } }] }
    : { ownerId };
  const [characters, locations, assets] = await Promise.all([
    prisma.studioCharacter.findMany({ where: characterWhere, select: { id: true, name: true, slug: true } }),
    prisma.studioLocation.findMany({ where: { ownerId }, select: { id: true, name: true, slug: true } }),
    prisma.studioLibraryAsset.findMany({
      where: { ownerId, sourceKind: "local_steve_link" },
      select: { id: true, title: true, family: true },
    }),
  ]);
  const wanted = /^(cheff|rasta|sergio|tuin)$/;
  const references: ProposalReference[] = [];
  for (const character of characters) {
    if (wanted.test(character.slug)) references.push({ kind: "character", id: character.id, name: character.name });
  }
  for (const location of locations) {
    if (location.slug === "tuin") references.push({ kind: "location", id: location.id, name: location.name });
  }
  for (const asset of assets) {
    const title = asset.title.toLocaleLowerCase("nl");
    if (asset.family === "music" || title.includes("reggae")) references.push({ kind: "audio", id: asset.id, name: asset.title });
    else if (asset.family === "voice") references.push({ kind: "audio", id: asset.id, name: asset.title });
    else if (asset.family === "brand" || title.includes("logo")) references.push({ kind: "brand", id: asset.id, name: asset.title });
  }
  return references;
}
