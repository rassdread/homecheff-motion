/**
 * Stable reference binding for live productions.
 * Missing required references stop the paid order. Other customers' assets stay isolated.
 */

export type LibraryReference = {
  id: string;
  ownerId: string;
  name: string;
  kind: "character" | "location" | "product" | "logo" | "voice" | "video";
  url: string | null;
  defaultClothing?: string | null;
  defaultAccessories?: string | null;
  appearanceMemory?: string | null;
  continuityNotes?: string | null;
  identityStrength?: string | null;
  voiceLock?: boolean | null;
  voiceProfile?: string | null;
  parentCharacterId?: string | null;
  visualKeywords?: string | null;
  referenceStorageKey?: string | null;
  referenceNotes?: string | null;
};

export type ShotReferenceNeed = {
  shotId: string;
  requiredIds: string[];
  optionalIds: string[];
  visibleCharacterIds: string[];
  speakerId: string | null;
  locationId: string | null;
  productIds: string[];
};

export function isolateOwnerReferences(ownerId: string, refs: LibraryReference[]): LibraryReference[] {
  return refs.filter((ref) => ref.ownerId === ownerId);
}

export function missingRequiredReferences(need: ShotReferenceNeed, refs: LibraryReference[]): string[] {
  return need.requiredIds.filter((id) => {
    const match = refs.find((ref) => ref.id === id);
    return !match || !match.url;
  });
}

export function bindShotReferences(input: {
  ownerId: string;
  need: ShotReferenceNeed;
  library: LibraryReference[];
  providerLimit?: number;
}): { ok: true; delivered: LibraryReference[] } | { ok: false; missing: string[]; delivered: LibraryReference[] } {
  const owned = isolateOwnerReferences(input.ownerId, input.library);
  const missing = missingRequiredReferences(input.need, owned);
  const ordered = [...input.need.requiredIds, ...input.need.optionalIds]
    .map((id) => owned.find((ref) => ref.id === id))
    .filter((ref): ref is LibraryReference => Boolean(ref?.url));
  const delivered = ordered.slice(0, input.providerLimit ?? 4);
  if (missing.length) return { ok: false, missing, delivered };
  return { ok: true, delivered };
}

export function rejectUnreadableReference(url: string | null, readable: boolean): boolean {
  return !url || !readable;
}

export function findOwnedReferenceById(ownerId: string, refs: LibraryReference[], id: string): LibraryReference | null {
  return isolateOwnerReferences(ownerId, refs).find((ref) => ref.id === id) ?? null;
}

export function findOwnedLocationReference(input: {
  ownerId: string;
  refs: LibraryReference[];
  locationId: string | null;
  locationReferenceIds?: string[];
}): LibraryReference | null {
  const owned = isolateOwnerReferences(input.ownerId, input.refs).filter((ref) => ref.kind === "location");
  for (const id of input.locationReferenceIds ?? []) {
    const match = owned.find((ref) => ref.id === id);
    if (match) return match;
  }
  if (!input.locationId) return null;
  return owned.find((ref) => ref.id === input.locationId || ref.name.toLocaleLowerCase("nl") === input.locationId!.toLocaleLowerCase("nl")) ?? null;
}
