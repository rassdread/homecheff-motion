/**
 * Requirements the existing production plan carries before the first image.
 * A neutral animation master stays separate from the approved identity.
 * This file does not call a provider and does not set an HC price.
 */

export type IntendedUse = "images" | "video" | "speaking_video" | "all";

export type ForwardRequirements = {
  intendedUse: IntendedUse;
  speak: boolean;
  listen: boolean;
  walk: boolean;
  headTurn: boolean;
  objects: boolean;
  otherCharacter: boolean;
  clothingChange: boolean;
  laterText: boolean;
  subtitles: boolean;
  languages: string[];
  reuseEpisode: boolean;
  alternateAngle: boolean;
  facialAnimationAfterMotion: boolean;
  combineExistingMedia: boolean;
  speaker: string | null;
  listener: string | null;
};

export type SourceMouth = "open_smile" | "neutral_closed" | "unknown";
export type SourceAngle = "compatible" | "incompatible" | "unknown";

export type AnimationSource = {
  mouth?: SourceMouth;
  angle?: SourceAngle;
  neutralMasterApproved?: boolean;
};

export type PreparationCheck = {
  id: string;
  status: "pass" | "fail" | "unverified";
};

const NAME = "(CHEFF|Rasta|Cheff)";
const SPEAK = "(?:uitleg|legt uit|praat|spreek|zegt|spreken|explain|speak|talk)";
const LISTEN = "(?:luister|listen)";

export function inferForwardRequirements(text: string, explicitUse?: IntendedUse): ForwardRequirements {
  const value = text.toLowerCase();
  const speak = new RegExp(SPEAK, "i").test(value);
  const listen = /luister|listen/.test(value);
  const walk = /loop|lopen|walk/.test(value);
  const headTurn = /draai|kijkt naar|turn/.test(value);
  const objects = /product|voetbal|bal|object/.test(value);
  const otherCharacter = new RegExp(`${NAME}.*${NAME}`, "i").test(text) || /twee personages|both characters/.test(value);
  const clothingChange = /andere kleding|andere kleren|outfit|clothing/.test(value);
  const laterText = /tekst|titel|text on|english text|engelse tekst/.test(value);
  const subtitles = /ondertitel|subtitle/.test(value);
  const languages = [
    /nederlands|dutch/.test(value) ? "nl" : "",
    /engels|english/.test(value) ? "en" : "",
  ].filter(Boolean);
  const reuseEpisode = /aflevering|opnieuw|episode|recurring/.test(value);
  const alternateAngle = /zijkant|profiel|andere hoek|profile|angle/.test(value);
  const combineExistingMedia = /combineer|bestaande video|existing footage/.test(value);
  const facialAnimationAfterMotion = speak;
  let intendedUse: IntendedUse = explicitUse ?? "video";
  if (!explicitUse && speak) intendedUse = "speaking_video";
  if (!explicitUse && /alle mogelijkheden|all uses/.test(value)) intendedUse = "all";
  if (!explicitUse && /alleen afbeelding|still image|afbeeldingen/.test(value) && !speak) intendedUse = "images";
  const speaker = speak ? firstName(text, SPEAK) : null;
  const listener = listen ? firstName(text, LISTEN) : null;
  return {
    intendedUse,
    speak,
    listen,
    walk,
    headTurn,
    objects,
    otherCharacter,
    clothingChange,
    laterText,
    subtitles,
    languages,
    reuseEpisode,
    alternateAngle,
    facialAnimationAfterMotion,
    combineExistingMedia,
    speaker,
    listener,
  };
}

function firstName(text: string, verb: string): string | null {
  const ahead = text.match(new RegExp(`${NAME}[^.!?]{0,48}${verb}`, "i"));
  if (ahead?.[1]) return ahead[1];
  const behind = text.match(new RegExp(`${verb}[^.!?]{0,48}${NAME}`, "i"));
  return behind?.[1] ?? null;
}

export function animationReadyImageLines(requirements: ForwardRequirements): string {
  if (!requirements.speak && !requirements.facialAnimationAfterMotion) return "";
  return [
    "ANIMATION MASTER, separate from the approved identity.",
    "Prepare a neutral reference with relaxed closed lips, a natural jaw, relaxed cheeks, open eyes and neutral eyebrows.",
    "Keep the recognizable face, hat, scarf, apron, gloves, proportions and illustration style.",
    "Do not leave a permanent open smile, visible teeth, a covered mouth, or text inside the character.",
    requirements.laterText ? "Leave open space for text that will be added later. Do not draw that text." : "",
    requirements.subtitles ? "Keep the lower frame usable for subtitles." : "",
    requirements.languages.length > 1 ? "Keep spoken audio, titles and subtitles as separate layers." : "",
    requirements.otherCharacter ? "Each person keeps their own face. The listener does not copy the speaker's mouth." : "",
  ].filter(Boolean).join(" ");
}

export function lipsyncAwareMotionLines(requirements: ForwardRequirements): string {
  if (!requirements.facialAnimationAfterMotion) {
    return requirements.walk ? "Natural walking. Do not add speech or moving lips." : "";
  }
  return [
    "LATER SPEECH. Keep a relaxed closed mouth during this motion.",
    "The head, eyes, body and hands may move naturally.",
    "Do not invent talking, extra teeth, a frozen smile, or a hand over the mouth.",
    requirements.headTurn ? "A turn of the head keeps the mouth and jaw visible." : "",
    requirements.listen ? "The listener reacts without using the speaker's mouth shapes." : "",
    requirements.walk ? "Walking continues while the mouth stays available for later speech." : "",
  ].filter(Boolean).join(" ");
}

export function cheffNeutralMasterRequest(): {
  replacesIdentity: false;
  operation: "image_edit";
  executable: false;
  source: string;
  prompt: string;
} {
  return {
    replacesIdentity: false,
    operation: "image_edit",
    executable: false,
    source: "Approved CHEFF close-up. The original identity image stays stored.",
    prompt: [
      "Create a separate neutral animation master of this same CHEFF.",
      "Keep the white chef hat, pale face, eyes, eyebrows, nose, green scarf, green apron, white gloves and the illustration style.",
      "Use the existing three-quarter pose.",
      "Relaxed closed mouth, friendly expression, natural chin, relaxed jaw, even cheeks.",
      "No visible teeth, no extra lip line, no stretched face.",
      "Do not replace the approved identity portrait.",
    ].join(" "),
  };
}

export function imageEditCommercialDecision(): {
  executable: false;
  hc: null;
  minimumDecision: string;
} {
  return {
    executable: false,
    hc: null,
    minimumDecision: "gpt-image-1 stopped on 2026-10-23. The edit endpoint to use is POST /v1/images/edits with gpt-image-2.5-sunburst. image_edit has no HC price. 12 HC belongs to image_generation and is not a measured edit price.",
  };
}

export function assessAnimationSource(
  requirements: ForwardRequirements,
  source: AnimationSource = {}
): { checks: PreparationCheck[]; motionAllowed: boolean } {
  const mouth = source.mouth ?? "unknown";
  const angle = source.angle ?? "unknown";
  const speech = requirements.speak || requirements.facialAnimationAfterMotion;
  const mouthStatus: PreparationCheck["status"] = !speech
    ? "pass"
    : source.neutralMasterApproved || mouth === "neutral_closed"
      ? "pass"
      : mouth === "open_smile"
        ? "fail"
        : "unverified";
  const angleStatus: PreparationCheck["status"] = !speech && !requirements.headTurn
    ? "pass"
    : angle === "incompatible"
      ? "fail"
      : angle === "compatible"
        ? "pass"
        : "unverified";
  const checks = [
    { id: "mouth", status: mouthStatus },
    { id: "angle", status: angleStatus },
    { id: "identity", status: "pass" as const },
  ];
  return {
    checks,
    motionAllowed: checks.every((check) => check.status !== "fail"),
  };
}

export function sheetCellPixels(input: {
  sheetWidth: number;
  sheetHeight: number;
  cols: number;
  rows: number;
  targetWidth: number;
  targetHeight: number;
}): { cellWidth: number; cellHeight: number; enoughForTarget: boolean } {
  const cellWidth = Math.floor(input.sheetWidth / input.cols);
  const cellHeight = Math.floor(input.sheetHeight / input.rows);
  return {
    cellWidth,
    cellHeight,
    enoughForTarget: cellWidth >= input.targetWidth && cellHeight >= input.targetHeight,
  };
}
