/**
 * Reusable flashbacks, time jumps, location changes and object continuity.
 * A flashback never invents a missing person or business.
 */

export type ContinuityObject = {
  id: string;
  shape: string;
  color: string;
  fill: string;
  size: string;
};

export type FlashbackPlan = {
  enabled: boolean;
  titleCard: string;
  rewindSound: boolean;
  whooshOut: boolean;
  whooshBack: boolean;
  matchCutObjectId: string | null;
  presentLocationId: string;
  flashbackLocationId: string;
  presentOutfitIds: Record<string, string>;
  flashbackOutfitIds: Record<string, string>;
  lockedObjects: ContinuityObject[];
  spokenLinesAdded: string[];
};

export function parseFlashbackInstruction(message: string | null | undefined): boolean {
  return /terugblik|flashback|tien minuten eerder|10 minuten eerder|even eerder/i.test(message ?? "");
}

export function planFlashback(input: {
  requested: boolean;
  presentLocationId: string;
  flashbackLocationId: string;
  characters: string[];
  presentOutfitIds: Record<string, string>;
  lockedObjects?: ContinuityObject[];
}): FlashbackPlan {
  const outfits = { ...input.presentOutfitIds };
  return {
    enabled: input.requested,
    titleCard: "10 MINUTEN EERDER…",
    rewindSound: input.requested,
    whooshOut: input.requested,
    whooshBack: input.requested,
    matchCutObjectId: input.lockedObjects?.[0]?.id ?? null,
    presentLocationId: input.presentLocationId,
    flashbackLocationId: input.flashbackLocationId,
    presentOutfitIds: outfits,
    flashbackOutfitIds: outfits,
    lockedObjects: input.lockedObjects ?? [],
    spokenLinesAdded: [],
  };
}

export function flashbackKeepsOutfit(plan: FlashbackPlan, characterName: string): boolean {
  return plan.presentOutfitIds[characterName] === plan.flashbackOutfitIds[characterName];
}

export function objectContinuityHolds(before: ContinuityObject, after: ContinuityObject): boolean {
  return before.id === after.id
    && before.shape === after.shape
    && before.color === after.color
    && before.fill === after.fill
    && before.size === after.size;
}

export function missingReferenceBlocksInvention(available: string[], required: string[]): {
  missing: string[];
  inventedReplacement: false;
} {
  return {
    missing: required.filter((id) => !available.includes(id)),
    inventedReplacement: false,
  };
}

export function streetViewMayEnterCommercialVideo(): false {
  return false;
}

export function streetViewMayBeSentToExternalProvider(permissionGranted: boolean): boolean {
  return permissionGranted === true;
}
