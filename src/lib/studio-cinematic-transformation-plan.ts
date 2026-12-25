/**
 * Prepared cinematic transformation architecture.
 * This plans shots. It does not start paid generation or produce the affiliate film.
 */

import { productionLockPromptForCharacters } from "@/lib/studio-character-production-lock";
import type { CharacterAppearancePlan } from "@/lib/studio-character-variant-selection";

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

export function planCinematicTransformation(kinds: CinematicShotKind[], appearances: CharacterAppearancePlan[] = []): {
  shots: CinematicShotPlan[];
  appearances: CharacterAppearancePlan[];
  affiliateCommercialProduced: false;
  paidGenerationStarted: false;
} {
  const lockPrompt = productionLockPromptForCharacters(
    (appearances.length ? appearances : [{ canonicalName: "CHEFF", canonicalCharacterId: "cinematic-character" }]).map((appearance) => ({
      id: appearance.canonicalCharacterId ?? "cinematic-character",
      name: appearance.canonicalName,
      defaultClothing: "",
      identityStrength: "strong",
    })),
  );
  const shots = kinds.map((kind) => ({
    kind,
    characterLockRequired: true as const,
    officialLogoOverlay: kind === "website-transition" || kind === "animation-to-photoreal",
    websiteCaptureRequired: kind === "website-transition",
    paidGenerationStarted: false as const,
    lockPrompt,
    note: kind === "animation-to-photoreal"
      ? "Een bewuste stijlwissel mag de geselecteerde variant wijzigen. Identiteit, kledinglock en stem blijven. De parent levert locks en vervangt het variantportret niet."
      : kind === "website-transition"
        ? "Echte websitebeelden komen uit een geautoriseerde opname, niet uit een verzonnen interface."
        : "Camerabeweging en effecten blijven binnen de bestaande character lock.",
  }));
  return { shots, appearances, affiliateCommercialProduced: false, paidGenerationStarted: false };
}
