/**
 * Reuse the visually approved affiliate review stills as start and end plates.
 * Previous plate versions stay on the character. This spends 0 HC.
 */

import { prisma } from "@/lib/prisma";
import { parseCharacterLooks } from "@/lib/studio-2-character";
import { selectApprovedAffiliateLooks, type ApprovedAffiliatePlates } from "@/lib/studio-affiliate-approved-plates";
import { storedImageUrl } from "@/server/studio/studio-character-media-data";

export type { ApprovedAffiliatePlates };
export { applyApprovedAffiliatePlates, selectApprovedAffiliateLooks } from "@/lib/studio-affiliate-approved-plates";

export async function loadApprovedAffiliatePlates(ownerId: string): Promise<ApprovedAffiliatePlates | null> {
  const designerRealistic = await prisma.studioCharacter.findFirst({
    where: { ownerId, name: "DESIGNER Realistisch" },
    select: { appearanceMemory: true },
  });
  if (!designerRealistic) return null;
  const selected = selectApprovedAffiliateLooks(parseCharacterLooks(designerRealistic.appearanceMemory ?? "").looks);
  if (!selected.walk?.imageUrl || !selected.smoke?.imageUrl || !selected.reveal?.imageUrl) return null;
  const walkUrl = await storedImageUrl(ownerId, selected.walk.imageUrl);
  const smokeUrl = await storedImageUrl(ownerId, selected.smoke.imageUrl);
  const revealUrl = await storedImageUrl(ownerId, selected.reveal.imageUrl);
  if (!walkUrl || !smokeUrl || !revealUrl) return null;
  return { walkUrl, smokeUrl, revealUrl };
}
