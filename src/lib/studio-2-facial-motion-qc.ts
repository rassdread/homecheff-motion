/**
 * Generic checks for natural human presentation.
 * A prompt or metadata row is not a visual measurement.
 * Photoreal people, stylized animation and deliberate comedy use different rules.
 */

export type FacialQcVerdict = "PASS" | "PARTIAL" | "FAIL" | "UNCERTAIN" | "NOT_CHECKED" | "NOT_APPLICABLE";

export type PresenterKind = "photoreal-human" | "stylized-animation" | "deliberate-comedy";

export type SceneIntent =
  | "business-presentation"
  | "product-presentation"
  | "dry-reaction"
  | "surprised-reaction"
  | "serious-message"
  | "cheerful-promo"
  | "informal-social";

export type RepairCause =
  | "insufficient-source"
  | "wrong-motion"
  | "short-generation"
  | "wrong-lipsync"
  | "wrong-montage"
  | "wrong-emotion"
  | "unsuitable-reuse";

export type RepairAction = "local-remount" | "lipsync-only" | "inspect-motion-source" | "new-motion" | "scene-only" | "keep-approved";

export type FacialMeasurements = {
  measuredFromPixels: boolean;
  durationSeconds: number | null;
  plannedSeconds: number | null;
  blinkCount: number | null;
  blinkTimes: number[];
  repeatedBlinkPattern: boolean | null;
  prolongedClosedEyes: boolean | null;
  stareDetected: boolean | null;
  loopLagSeconds: number | null;
  loopScore: number | null;
  duplicateFrames: boolean | null;
  reversePlayback: boolean | null;
  frozenFace: boolean | null;
  identityDrift: boolean | null;
  faceDetected: boolean | null;
};

export type FacialQcReport = {
  eyes: FacialQcVerdict;
  identity: FacialQcVerdict;
  motion: FacialQcVerdict;
  emotion: FacialQcVerdict;
  reasons: string[];
};

const NATURAL_BLINK_MAX_PER_10S = 8;

export function presentationMotionPrompt(input: {
  kind: PresenterKind;
  intent: SceneIntent;
  spokenText?: string | null;
}): string {
  if (input.kind === "stylized-animation") {
    return [
      "Keep the stylized character design, proportions and costume.",
      "Use clear readable animation that matches the scene.",
      "Do not turn the character into a photoreal human.",
      input.intent === "surprised-reaction"
        ? "A comic reaction may be larger than a business presentation."
        : "Keep the performance readable and consistent.",
    ].join(" ");
  }
  if (input.kind === "deliberate-comedy" || input.intent === "dry-reaction") {
    return [
      "Keep the exact facial identity and clothing.",
      "The reaction stays dry, serious and lightly disapproving.",
      "Do not add a sales smile or forced enthusiasm.",
      "Blinking stays natural and infrequent.",
      "No looping facial animation and no repeated motion cycle.",
    ].join(" ");
  }
  if (input.intent === "surprised-reaction") {
    return [
      "Keep the exact facial identity.",
      "Show a genuine surprised reaction that matches the line.",
      "Do not replace surprise with exaggerated sales enthusiasm.",
      "Blinking stays natural. No looping motion.",
    ].join(" ");
  }
  if (input.intent === "serious-message") {
    return [
      "Keep the exact facial identity, skin texture and clothing.",
      "Speak calmly and sincerely to the camera.",
      "No forced smile and no sales energy.",
      "Natural eye contact, infrequent blinking, continuous motion, no loop.",
    ].join(" ");
  }
  const studioLift = /studio/i.test(input.spokenText ?? "")
    ? "When the platform or studio is mentioned, allow a slightly warmer enthusiasm."
    : "Keep a warm, personal and lightly enthusiastic presentation.";
  return [
    "A realistic, relaxed and confident presenter speaking directly to the camera.",
    "Maintain exact facial identity, natural skin texture, facial proportions, hairstyle, facial hair and clothing.",
    "Warm, approachable and mildly enthusiastic. A subtle genuine smile may appear.",
    "Comfortable eye contact with small natural gaze adjustments.",
    "Blinking is spontaneous, subtle and infrequent. No repetitive blinking, prolonged eye closure or rhythmic eyelids.",
    "Small conversational head movement, subtle breathing, calm posture.",
    "A small functional hand gesture only where physically appropriate.",
    studioLift,
    "No looping facial animation, no copied movement, no staring, no identity drift, no beauty filter, no background deformation.",
  ].join(" ");
}

export function emotionMatchesScene(input: {
  kind: PresenterKind;
  intent: SceneIntent;
  observed: "dry" | "warm" | "surprised" | "comic" | "flat" | "unknown";
}): FacialQcVerdict {
  if (input.observed === "unknown") return "NOT_CHECKED";
  if (input.kind === "deliberate-comedy" || input.intent === "dry-reaction") {
    return input.observed === "dry" || input.observed === "comic" ? "PASS" : "FAIL";
  }
  if (input.intent === "surprised-reaction") {
    return input.observed === "surprised" ? "PASS" : input.observed === "comic" ? "PARTIAL" : "FAIL";
  }
  if (input.intent === "business-presentation" || input.intent === "product-presentation" || input.intent === "cheerful-promo") {
    if (input.observed === "warm") return "PASS";
    if (input.observed === "flat") return "PARTIAL";
    return "FAIL";
  }
  if (input.intent === "serious-message") {
    return input.observed === "flat" || input.observed === "warm" ? "PASS" : "FAIL";
  }
  return input.observed === "warm" || input.observed === "flat" ? "PASS" : "PARTIAL";
}

export function reviewFacialMeasurements(input: {
  kind: PresenterKind;
  intent: SceneIntent;
  measurements: FacialMeasurements;
  observedEmotion?: "dry" | "warm" | "surprised" | "comic" | "flat" | "unknown";
}): FacialQcReport {
  const reasons: string[] = [];
  const m = input.measurements;
  if (!m.measuredFromPixels) {
    return {
      eyes: "NOT_CHECKED",
      identity: "NOT_CHECKED",
      motion: "NOT_CHECKED",
      emotion: "NOT_CHECKED",
      reasons: ["pixel-measurement-missing"],
    };
  }

  let eyes: FacialQcVerdict = "PASS";
  if (input.kind !== "photoreal-human") {
    eyes = "NOT_APPLICABLE";
  } else if (m.faceDetected === false) {
    eyes = "UNCERTAIN";
    reasons.push("face-not-detected");
  } else {
    const seconds = m.durationSeconds ?? 0;
    const blinkLimit = Math.max(3, Math.ceil((seconds / 10) * NATURAL_BLINK_MAX_PER_10S));
    if (m.prolongedClosedEyes) {
      eyes = "FAIL";
      reasons.push("prolonged-closed-eyes");
    }
    if (m.repeatedBlinkPattern) {
      eyes = "FAIL";
      reasons.push("repeated-blink-pattern");
    }
    if (typeof m.blinkCount === "number" && m.blinkCount > blinkLimit) {
      eyes = "FAIL";
      reasons.push("frequent-blinking");
    }
    if (m.stareDetected) {
      eyes = eyes === "FAIL" ? "FAIL" : "PARTIAL";
      reasons.push("stare");
    }
  }

  let identity: FacialQcVerdict = "PASS";
  if (m.identityDrift) {
    identity = "FAIL";
    reasons.push("identity-drift");
  } else if (m.faceDetected === false) {
    identity = "UNCERTAIN";
  }

  let motion: FacialQcVerdict = "PASS";
  if (m.plannedSeconds && m.durationSeconds && m.durationSeconds + 0.08 < m.plannedSeconds) {
    motion = "FAIL";
    reasons.push("source-too-short");
  }
  if ((m.loopScore ?? 1) < 0.85) {
    motion = "FAIL";
    reasons.push(`loop-${m.loopLagSeconds}s`);
  }
  if (m.duplicateFrames) {
    motion = "FAIL";
    reasons.push("duplicate-frames");
  }
  if (m.reversePlayback) {
    motion = "FAIL";
    reasons.push("reverse-playback");
  }
  if (m.frozenFace) {
    motion = "FAIL";
    reasons.push("frozen-face");
  }

  const emotion = emotionMatchesScene({
    kind: input.kind,
    intent: input.intent,
    observed: input.observedEmotion ?? "unknown",
  });

  return { eyes, identity, motion, emotion, reasons };
}

export function selectFacialRepair(input: {
  report: FacialQcReport;
  montageLoop: boolean;
  lipsyncChangedEyes: boolean;
  sourceMotionNatural: boolean | null;
  sourceTooShort: boolean;
  emotionMismatch: boolean;
}): { cause: RepairCause; action: RepairAction; keepApproved: true; customerCreativeWish: false } {
  if (input.montageLoop) {
    return { cause: "wrong-montage", action: "local-remount", keepApproved: true, customerCreativeWish: false };
  }
  if (input.sourceTooShort) {
    return { cause: "short-generation", action: "new-motion", keepApproved: true, customerCreativeWish: false };
  }
  if (input.report.motion === "FAIL" && input.lipsyncChangedEyes && input.sourceMotionNatural) {
    return { cause: "wrong-lipsync", action: "lipsync-only", keepApproved: true, customerCreativeWish: false };
  }
  if (input.report.eyes === "FAIL" && input.lipsyncChangedEyes && input.sourceMotionNatural) {
    return { cause: "wrong-lipsync", action: "lipsync-only", keepApproved: true, customerCreativeWish: false };
  }
  if (input.report.eyes === "FAIL" && input.sourceMotionNatural === false) {
    return { cause: "wrong-motion", action: "new-motion", keepApproved: true, customerCreativeWish: false };
  }
  if (input.emotionMismatch || input.report.emotion === "FAIL") {
    return { cause: "wrong-emotion", action: "scene-only", keepApproved: true, customerCreativeWish: false };
  }
  if (input.report.identity === "FAIL") {
    return { cause: "insufficient-source", action: "new-motion", keepApproved: true, customerCreativeWish: false };
  }
  if (input.report.motion === "FAIL") {
    return { cause: "unsuitable-reuse", action: "inspect-motion-source", keepApproved: true, customerCreativeWish: false };
  }
  return { cause: "wrong-motion", action: "keep-approved", keepApproved: true, customerCreativeWish: false };
}

export function technicalDefectIsCustomerWish(): false {
  return false;
}
