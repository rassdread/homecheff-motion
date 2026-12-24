/**
 * Prepared cinematic transformation architecture.
 * This plans shots. It does not start paid generation or produce the affiliate film.
 */

import { productionLockPromptForCharacters } from "@/lib/studio-character-production-lock";

export type CinematicShotKind =
  | "animation-to-photoreal"
  | "magic-transformation"
  | "dynamic-camera"
  | "cinematic-effect"
  | "website-transition"
  | "action"
  | "mystery";

export type CinematicShotPlan = {
  kind: CinematicShotKind;
  characterLockRequired: true;
  officialLogoOverlay: boolean;
  websiteCaptureRequired: boolean;
  paidGenerationStarted: false;
  lockPrompt: string;
  note: string;
};

export function planCinematicTransformation(kinds: CinematicShotKind[]): {
  shots: CinematicShotPlan[];
  affiliateCommercialProduced: false;
  paidGenerationStarted: false;
} {
  const lockPrompt = productionLockPromptForCharacters([
    { id: "cinematic-character", name: "CHEFF", defaultClothing: "", identityStrength: "strong" },
  ]);
  const shots = kinds.map((kind) => ({
    kind,
    characterLockRequired: true as const,
    officialLogoOverlay: kind === "website-transition" || kind === "animation-to-photoreal",
    websiteCaptureRequired: kind === "website-transition",
    paidGenerationStarted: false as const,
    lockPrompt,
    note: kind === "animation-to-photoreal"
      ? "Dezelfde character lock blijft gelden tijdens de stijlwissel. De originele variant blijft staan. Een stijlwissel mag gezicht, kleding of stem niet vervangen."
      : kind === "website-transition"
        ? "Echte websitebeelden komen uit een geautoriseerde opname, niet uit een verzonnen interface."
        : "Camerabeweging en effecten blijven binnen de bestaande character lock.",
  }));
  return { shots, affiliateCommercialProduced: false, paidGenerationStarted: false };
}
