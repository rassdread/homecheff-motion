/**
 * Paid live generation stays off until the owner explicitly opens it.
 * Phase A may open plates, speech, analysis and preproduction audio.
 * Motion and lipsync stay closed until a later approval.
 */

export type PaidLiveKind = "plate" | "speech" | "vision" | "sfx" | "music" | "motion" | "lipsync" | string;

export function paidLiveGenerationAllowed(kind: PaidLiveKind = "plate"): boolean {
  if (kind === "motion" || kind === "lipsync") {
    return process.env.STUDIO_PAID_LIVE_MOTION === "1";
  }
  return process.env.STUDIO_PAID_PHASE_A === "1" || process.env.STUDIO_PAID_LIVE_GENERATION === "1";
}

export function assertPaidLiveGenerationAllowed(kind: string): void {
  if (!paidLiveGenerationAllowed(kind)) {
    throw new Error(`PAID_GENERATION_DISABLED:${kind}`);
  }
}

export const PHASE_A_MAXIMUM_USD = 1.1714;
export const PHASE_A_ESTIMATED_USD = 0.7234;
export const PHASE_A_VISION_USD = 0.168;
