/**
 * Sequential commercial finish.
 * Two commercial cards or two commercial voice-overs may never share time.
 */

export type TimedWindow = {
  id: string;
  start: number;
  end: number;
};

export type CommercialTake = {
  id: string;
  start: number;
  seconds: number;
};

export type SequentialFinishPlan = {
  emmaStart: number;
  emmaEnd: number;
  marketStart: number;
  marketEnd: number;
  studioStart: number;
  studioEnd: number;
  studioVoStart: number;
  studioVoEnd: number;
  endStart: number;
  endEnd: number;
  pictureSeconds: number;
  gapSeconds: number;
};

export const COMMERCIAL_GAP_SECONDS = 0.22;
export const MARKET_READ_SECONDS = 2.2;
export const END_CARD_SECONDS = 3;
export const MIN_CARD_READ_SECONDS = 1.6;

export function windowsOverlap(left: TimedWindow, right: TimedWindow, epsilon = 0.001): boolean {
  return left.start < right.end - epsilon && right.start < left.end - epsilon;
}

export function countWindowOverlaps(windows: TimedWindow[]): number {
  let count = 0;
  for (let i = 0; i < windows.length; i += 1) {
    for (let j = i + 1; j < windows.length; j += 1) {
      if (windowsOverlap(windows[i]!, windows[j]!)) count += 1;
    }
  }
  return count;
}

export function sequenceCommercialTakes(takes: CommercialTake[], gapSeconds = COMMERCIAL_GAP_SECONDS): CommercialTake[] {
  const next = takes.map((take) => ({ ...take }));
  for (let index = 1; index < next.length; index += 1) {
    const previous = next[index - 1]!;
    const current = next[index]!;
    const minStart = previous.start + previous.seconds + gapSeconds;
    if (current.start < minStart) current.start = minStart;
  }
  return next;
}

export function planSequentialFinish(input: {
  pictureSeconds: number;
  emmaStart: number;
  emmaSeconds: number;
  studioSeconds: number;
  marketReadSeconds?: number;
  endCardSeconds?: number;
  gapSeconds?: number;
}): SequentialFinishPlan {
  const gapSeconds = input.gapSeconds ?? COMMERCIAL_GAP_SECONDS;
  const marketReadSeconds = Math.max(MIN_CARD_READ_SECONDS, input.marketReadSeconds ?? MARKET_READ_SECONDS);
  const endCardSeconds = input.endCardSeconds ?? END_CARD_SECONDS;
  const emmaStart = Math.max(0, input.emmaStart);
  const emmaEnd = emmaStart + Math.max(0, input.emmaSeconds);
  const marketStart = emmaEnd + gapSeconds;
  const marketEnd = marketStart + marketReadSeconds;
  const studioStart = marketEnd + gapSeconds;
  const studioSeconds = Math.max(0.4, input.studioSeconds);
  const studioEnd = studioStart + studioSeconds;
  const endStart = studioEnd + gapSeconds;
  const endEnd = endStart + endCardSeconds;
  return {
    emmaStart,
    emmaEnd,
    marketStart,
    marketEnd,
    studioStart,
    studioEnd,
    studioVoStart: studioStart,
    studioVoEnd: studioEnd,
    endStart,
    endEnd,
    pictureSeconds: Math.max(input.pictureSeconds, endEnd),
    gapSeconds,
  };
}

export function commercialCardsFromPlan(plan: SequentialFinishPlan): TimedWindow[] {
  return [
    { id: "emma", start: plan.emmaStart, end: plan.emmaEnd },
    { id: "market", start: plan.marketStart, end: plan.marketEnd },
    { id: "studio", start: plan.studioStart, end: plan.studioEnd },
    { id: "end", start: plan.endStart, end: plan.endEnd },
  ];
}

export function commercialVoiceoversFromPlan(plan: SequentialFinishPlan): TimedWindow[] {
  return [
    { id: "emma-vo", start: plan.emmaStart, end: plan.emmaEnd },
    { id: "studio-vo", start: plan.studioVoStart, end: plan.studioVoEnd },
  ];
}

export function cardReadTimeQc(windows: TimedWindow[], minSeconds = MIN_CARD_READ_SECONDS): Array<{ id: string; verdict: "pass" | "fail"; note: string }> {
  return windows.map((window) => {
    const duration = window.end - window.start;
    return {
      id: `${window.id}-read-time`,
      verdict: duration + 0.001 >= minSeconds ? "pass" as const : "fail" as const,
      note: duration + 0.001 >= minSeconds
        ? `${window.id} blijft ${duration.toFixed(2)} s leesbaar.`
        : `${window.id} blijft maar ${duration.toFixed(2)} s staan.`,
    };
  });
}

export function resyncWindowAfterCut<T extends { start: number; end: number }>(cue: T, cutStart: number, cutDuration: number): T | null {
  if (cutDuration <= 0) return cue;
  const cutEnd = cutStart + cutDuration;
  if (cue.end <= cutStart) return cue;
  if (cue.start >= cutEnd) {
    return { ...cue, start: Number((cue.start - cutDuration).toFixed(3)), end: Number((cue.end - cutDuration).toFixed(3)) };
  }
  if (cue.start >= cutStart && cue.end <= cutEnd) return null;
  const start = cue.start < cutStart ? cue.start : cutStart;
  const end = cue.end > cutEnd ? cue.end - cutDuration : cutStart;
  if (end - start < 0.08) return null;
  return { ...cue, start, end };
}

export function resyncCuesAfterCut<T extends { start: number; end: number }>(cues: T[], cutStart: number, cutDuration: number): T[] {
  return cues.map((cue) => resyncWindowAfterCut(cue, cutStart, cutDuration)).filter((cue): cue is T => Boolean(cue));
}
