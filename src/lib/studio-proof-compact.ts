/**
 * Unpaid trim of the existing 7.64s dialogue proof.
 * The numbers come from frames of that file: CHEFF is still looking with his
 * hand down at 3.8s, and the open hand is up by 4.65s. The speech files stay whole.
 */
export const PROOF_COMPACT_CUT = {
  rastaEnd: 2.56,
  reactionFrom: 3.8,
  reactionTo: 4.65,
  cheffFrom: 5.24,
  sourceEnd: 7.64,
  punchGapStart: 1.035,
  punchGapEnd: 1.491,
} as const;

export function proofCompactTiming() {
  const pause = round(PROOF_COMPACT_CUT.reactionTo - PROOF_COMPACT_CUT.reactionFrom);
  const cheffSeconds = round(PROOF_COMPACT_CUT.sourceEnd - PROOF_COMPACT_CUT.cheffFrom);
  const duration = round(PROOF_COMPACT_CUT.rastaEnd + pause + cheffSeconds);
  const cheffAt = round(PROOF_COMPACT_CUT.rastaEnd + pause);
  return {
    pauseSeconds: pause,
    rastaSeconds: PROOF_COMPACT_CUT.rastaEnd,
    cheffSeconds,
    durationSeconds: duration,
    cheffAt,
    punchFrom: round(cheffAt + PROOF_COMPACT_CUT.punchGapStart),
    punchTo: round(cheffAt + PROOF_COMPACT_CUT.punchGapEnd),
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
