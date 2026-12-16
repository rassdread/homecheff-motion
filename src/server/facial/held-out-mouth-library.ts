/**
 * Picks a recovered mouth by how open it is.
 * A frame inside the test interval cannot be used as a reference.
 */

export type MouthCandidate = {
  id: string;
  timeSeconds: number;
  openness: number;
};

export function referenceMouths(input: {
  candidates: MouthCandidate[];
  testStart: number;
  testEnd: number;
}): MouthCandidate[] {
  return input.candidates
    .filter((candidate) => candidate.timeSeconds < input.testStart || candidate.timeSeconds >= input.testEnd)
    .slice()
    .sort((a, b) => a.openness - b.openness);
}

export function mouthForOpenness(references: MouthCandidate[], openness: number): MouthCandidate | null {
  if (references.length === 0) return null;
  const clamped = Math.max(0, Math.min(1, openness));
  const index = Math.round(clamped * (references.length - 1));
  return references[index] ?? null;
}

/** Listener samples stay closed. Speaker openness is not copied onto them. */
export function listenerOpenness(speakerOpenness: number[], listenerCount: number): number[] {
  return Array.from({ length: listenerCount }, () => 0);
}

export function speakerOwnsInterval(input: { characterId: string; speakerId: string }): boolean {
  return input.characterId === input.speakerId;
}
