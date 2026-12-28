/**
 * Paid live generation stays off until the owner explicitly opens it.
 * Phase A may open plates, speech, analysis and preproduction audio.
 * Motion and lipsync stay closed until a later approval.
 * A temporary 5.73F test may open only the scoped Steve trial.
 */

import { currentPaidActorEmail } from "@/lib/studio-paid-actor";
import { fase573fPaidKindAllowed, fase573fPaidTestAllowed } from "@/lib/studio-fase573f-paid-test";
import { fase575PaidKindAllowed, fase575PaidTestAllowed } from "@/lib/studio-fase575-test-access";
import { isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";

export type PaidLiveKind = "plate" | "speech" | "vision" | "sfx" | "music" | "motion" | "lipsync" | string;

export function paidLiveGenerationAllowed(kind: PaidLiveKind = "plate", email?: string | null): boolean {
  const actor = email === undefined ? currentPaidActorEmail() : email;
  if (fase573fPaidTestAllowed(actor) && fase573fPaidKindAllowed(kind)) {
    return true;
  }
  if (fase575PaidTestAllowed(actor) && fase575PaidKindAllowed(kind)) {
    return true;
  }
  if (isolatedCertificationPaidAllowed(actor)) {
    return true;
  }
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
