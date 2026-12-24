/**
 * Prepared cinematic transformation architecture.
 * This plans shots. It does not start paid generation or produce the affiliate film.
 */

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
  note: string;
};

export function planCinematicTransformation(kinds: CinematicShotKind[]): {
  shots: CinematicShotPlan[];
  affiliateCommercialProduced: false;
  paidGenerationStarted: false;
} {
  const shots = kinds.map((kind) => ({
    kind,
    characterLockRequired: true as const,
    officialLogoOverlay: kind === "website-transition" || kind === "animation-to-photoreal",
    websiteCaptureRequired: kind === "website-transition",
    paidGenerationStarted: false as const,
    note: kind === "animation-to-photoreal"
      ? "Dezelfde character lock blijft gelden tijdens de stijlwissel. De originele variant blijft staan."
      : kind === "website-transition"
        ? "Echte websitebeelden komen uit een geautoriseerde opname, niet uit een verzonnen interface."
        : "Camerabeweging en effecten blijven binnen de bestaande character lock.",
  }));
  return { shots, affiliateCommercialProduced: false, paidGenerationStarted: false };
}
