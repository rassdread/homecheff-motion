/**
 * Smallest repair after a failed internal check.
 * Automatic retries stay inside a configured budget.
 */

export type RepairAction =
  | "text_only"
  | "subtitles_only"
  | "audio_mix_only"
  | "sfx_only"
  | "speech_only"
  | "lipsync_only"
  | "motion_only"
  | "plate_and_dependents"
  | "location_shots_only"
  | "internal_review";

export type RepairPlan = {
  action: RepairAction;
  pictureRegen: boolean;
  speechRegen: boolean;
  maxAttempts: number;
  maxCredits: number;
  chargeCustomer: false;
};

export const DEFAULT_REPAIR_BUDGET = {
  maxAttempts: 2,
  maxCredits: 80,
};

export function planTargetedRepair(defect: string, budget = DEFAULT_REPAIR_BUDGET): RepairPlan {
  const text = defect.toLocaleLowerCase("nl");
  const base = { maxAttempts: budget.maxAttempts, maxCredits: budget.maxCredits, chargeCustomer: false as const };
  if (/ondertitel/.test(text)) return { ...base, action: "subtitles_only", pictureRegen: false, speechRegen: false };
  if (/muziek|volume|balans/.test(text)) return { ...base, action: "audio_mix_only", pictureRegen: false, speechRegen: false };
  if (/bel|drum|effect|geluid/.test(text)) return { ...base, action: "sfx_only", pictureRegen: false, speechRegen: false };
  if (/tekst|titel|branding|eindkaart/.test(text)) return { ...base, action: "text_only", pictureRegen: false, speechRegen: false };
  if (/stem/.test(text)) return { ...base, action: "speech_only", pictureRegen: false, speechRegen: true };
  if (/lipsync/.test(text)) return { ...base, action: "lipsync_only", pictureRegen: false, speechRegen: false };
  if (/beweging|knipper/.test(text)) return { ...base, action: "motion_only", pictureRegen: true, speechRegen: false };
  if (/schaal|verhouding|plaat|te klein|miniatuur|poppenhuis/.test(text)) return { ...base, action: "plate_and_dependents", pictureRegen: true, speechRegen: false };
  if (/locatie|kraam|woonkamer/.test(text)) return { ...base, action: "location_shots_only", pictureRegen: true, speechRegen: false };
  return { ...base, action: "internal_review", pictureRegen: false, speechRegen: false };
}

export function repairBudgetExceeded(input: { attempts: number; creditsUsed: number; budget?: typeof DEFAULT_REPAIR_BUDGET }): boolean {
  const budget = input.budget ?? DEFAULT_REPAIR_BUDGET;
  return input.attempts >= budget.maxAttempts || input.creditsUsed >= budget.maxCredits;
}
