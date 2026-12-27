import { isHomeCheffSeriesOwnerEmail } from "@/lib/studio-homecheff-brand-voice";

/** Gemini trial routes are owner/series production tools, not a customer catalog action. */
export function geminiTrialRouteAllowed(email: string | null | undefined): boolean {
  return isHomeCheffSeriesOwnerEmail(email);
}
