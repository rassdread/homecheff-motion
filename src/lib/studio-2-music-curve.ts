/**
 * A music bed is a list of gains on a continuous track.
 * The cues come from the caller. This file has no episode of its own.
 */

export type MusicCue = {
  at: number;
  until: number;
  gain: number;
};

export function musicGainAt(cues: MusicCue[], second: number): number {
  const hit = cues.find((cue) => second >= cue.at && second < cue.until);
  return hit?.gain ?? 0;
}

export type MusicMoment = {
  id: "open" | "approach" | "stop" | "return" | "travel" | "reveal" | "punchline" | "resume" | "brand" | "group" | "end";
  at: number;
};

const MOMENT_GAIN: Record<MusicMoment["id"], number> = {
  open: 0.34,
  approach: 0.16,
  stop: 0,
  return: 0.14,
  travel: 0.24,
  reveal: 0.12,
  punchline: 0,
  resume: 0.18,
  brand: 0.16,
  group: 0.26,
  end: 0,
};

/** Gains follow the moments the caller measured. No episode clock lives here. */
export function musicCuesFromMoments(moments: MusicMoment[]): MusicCue[] {
  const ordered = [...moments].sort((left, right) => left.at - right.at);
  return ordered.slice(0, -1).map((moment, index) => ({
    at: moment.at,
    until: ordered[index + 1]?.at ?? moment.at,
    gain: MOMENT_GAIN[moment.id],
  }));
}
