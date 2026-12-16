/**
 * Decisions for a two-face shot. A low score skips the face.
 * Screen side never selects the character.
 */

export type FaceObservation = {
  characterId: string;
  templateId: string;
  score: number;
  minimumScore: number;
};

export function faceMayBeEdited(observation: FaceObservation): boolean {
  return observation.score >= observation.minimumScore && observation.characterId === observation.templateId;
}

export function listenerStaysUntouched(input: { characterId: string; speakerId: string | null }): boolean {
  return input.speakerId === null || input.characterId !== input.speakerId;
}

/** Same pixels placed back on the same box differ only by the shift we introduce. */
export function roundTripError(original: number[], returned: number[]): number {
  const count = Math.min(original.length, returned.length);
  if (count === 0) return 0;
  let sum = 0;
  for (let index = 0; index < count; index += 1) sum += Math.abs((original[index] ?? 0) - (returned[index] ?? 0));
  return sum / count;
}
