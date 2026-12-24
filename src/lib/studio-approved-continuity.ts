/**
 * Scene-to-scene continuity uses the canonical portrait plus approved prior media.
 * Rejected or unvalidated plates never become the next reference.
 * The previous generated image is never the only identity source.
 */

export type ContinuityShot = {
  id: string;
  plateUrl?: string | null;
  plateApproved?: boolean | null;
  characters: string[];
  locationId?: string | null;
};

export type ContinuitySelection = {
  plateUrl: string | null;
  sourceShotId: string | null;
  reason: "approved-same-location" | "approved-same-character" | "none";
  canonicalRequired: true;
};

export function plateMayServeAsContinuity(shot: ContinuityShot, cursorIndex: number, shotIndex: number): boolean {
  if (!shot.plateUrl) return false;
  if (shot.plateApproved === false) return false;
  if (shot.plateApproved === true) return true;
  return shotIndex < cursorIndex;
}

export function selectApprovedContinuityPlate(input: {
  shots: ContinuityShot[];
  current: ContinuityShot;
  cursor: number;
  nextLocation: string | null;
  locationForShot?: (shot: ContinuityShot) => string | null;
}): ContinuitySelection {
  const locationOf = input.locationForShot ?? ((shot: ContinuityShot) => shot.locationId ?? null);
  const approved = input.shots
    .map((shot, index) => ({ shot, index }))
    .filter(({ shot, index }) => shot.id !== input.current.id && plateMayServeAsContinuity(shot, input.cursor, index));
  const sameLocation = [...approved].reverse().find(({ shot }) => locationOf(shot) === input.nextLocation);
  if (sameLocation?.shot.plateUrl) {
    return {
      plateUrl: sameLocation.shot.plateUrl,
      sourceShotId: sameLocation.shot.id,
      reason: "approved-same-location",
      canonicalRequired: true,
    };
  }
  const sameCharacter = [...approved].reverse().find(({ shot }) => shot.characters.some((name) => input.current.characters.includes(name)));
  if (sameCharacter?.shot.plateUrl) {
    return {
      plateUrl: sameCharacter.shot.plateUrl,
      sourceShotId: sameCharacter.shot.id,
      reason: "approved-same-character",
      canonicalRequired: true,
    };
  }
  return { plateUrl: null, sourceShotId: null, reason: "none", canonicalRequired: true };
}

export function orderPlateReferences<T>(input: {
  canonical: T[];
  continuity: T[];
  location: T[];
  limit?: number;
}): T[] {
  const limit = input.limit ?? 4;
  const ordered = [...input.canonical, ...input.continuity, ...input.location];
  const keptCanonical = input.canonical.slice(0, limit);
  const remaining = Math.max(0, limit - keptCanonical.length);
  const extras = [...input.continuity, ...input.location].slice(0, remaining);
  return [...keptCanonical, ...extras].length ? [...keptCanonical, ...extras] : ordered.slice(0, limit);
}
