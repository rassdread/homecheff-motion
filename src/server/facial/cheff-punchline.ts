/**
 * CHEFF punchline facts reused from the existing production.
 * The Rhubarb cues are the phonetic JSON already produced locally.
 * Nothing here calls a provider or generates an image.
 */

import type { ExpressionBeat, RhubarbCue } from "@/server/facial/viseme-timeline";
import { withManualAnchors, type FacialRig } from "@/server/facial/facial-rig";

export const CHEFF_PUNCHLINE = {
  projectId: "cmxjiihvr0001p20292yody8e",
  characterId: "cheff",
  voiceName: "Victor",
  voiceModel: "eleven_v3",
  spokenText: "GROWN, mon ami. Niet blown!",
  subtitleText: "GROWN, mon ami. Niet blowen!",
  audioSeconds: 2.4,
  videoWidth: 362,
  videoHeight: 520,
  framesPerSecond: 24,
  videoFrames: 57,
  videoSeconds: 2.375,
} as const;

/** Phonetic recognizer output from Rhubarb 1.14.0 on the existing Victor recording. */
export const CHEFF_PUNCHLINE_RHUBARB_CUES: RhubarbCue[] = [
  { start: 0, end: 0.01, value: "X" },
  { start: 0.01, end: 0.29, value: "D" },
  { start: 0.29, end: 0.43, value: "E" },
  { start: 0.43, end: 0.57, value: "F" },
  { start: 0.57, end: 0.65, value: "A" },
  { start: 0.65, end: 1.04, value: "B" },
  { start: 1.04, end: 1.46, value: "X" },
  { start: 1.46, end: 1.72, value: "B" },
  { start: 1.72, end: 1.85, value: "A" },
  { start: 1.85, end: 1.91, value: "C" },
  { start: 1.91, end: 2.04, value: "E" },
  { start: 2.04, end: 2.11, value: "F" },
  { start: 2.11, end: 2.39, value: "E" },
  { start: 2.39, end: 2.4, value: "X" },
];

/**
 * Shapes this sentence actually uses.
 * G and H do not occur: there is no F/V and no long L.
 */
export const CHEFF_PUNCHLINE_USED_SHAPES = ["A", "B", "C", "D", "E", "F", "X"] as const;

export const CHEFF_PUNCHLINE_UNUSED_EXTENDED = ["G", "H"] as const;

/**
 * Director beats for this line. They steer expression only.
 * They do not ask Vidu to regenerate the body.
 */
export const CHEFF_PUNCHLINE_EXPRESSIONS: ExpressionBeat[] = [
  { start: 0.01, end: 0.57, expressionId: "warning", intensity: 0.7 },
  { start: 0.57, end: 1.04, expressionId: "sarcastic", intensity: 0.45 },
  { start: 1.04, end: 1.46, expressionId: "look-at-partner", intensity: 0.4 },
  { start: 1.46, end: 2.17, expressionId: "dry-comic", intensity: 0.65 },
  { start: 2.17, end: 2.4, expressionId: "relaxed", intensity: 0.3 },
];

export type DutchTimingIssue = {
  code:
    | "english-acoustic-model"
    | "missed-bilabial"
    | "unexpected-closure"
    | "rest-too-short";
  detail: string;
};

/**
 * The phonetic model is CMU Sphinx US English.
 * These issues were read off the stored cues. They are not a new transcription.
 */
export function assessDutchPunchlineTiming(cues: RhubarbCue[]): DutchTimingIssue[] {
  const issues: DutchTimingIssue[] = [
    {
      code: "english-acoustic-model",
      detail: "Rhubarb phonetic mode uses an English acoustic model, so Dutch and French words are not a verified recognition.",
    },
  ];
  const ami = cues.find((cue) => cue.start === 0.65 && cue.value === "B");
  const amiClosure = cues.find((cue) => cue.start > 0.65 && cue.end <= 1.04 && cue.value === "A");
  if (ami && !amiClosure) {
    issues.push({
      code: "missed-bilabial",
      detail: "The M in ami has no A closure. The only A in the first sentence is the short cue at 0.57 s, before ami.",
    });
  }
  const nietClosure = cues.find((cue) => cue.start === 1.72 && cue.value === "A");
  if (nietClosure) {
    issues.push({
      code: "unexpected-closure",
      detail: "Niet has no P, B or M, but the recognizer closes the lips from 1.72 s to 1.85 s.",
    });
  }
  const lastSpeech = [...cues].reverse().find((cue) => cue.value !== "X");
  const finalRest = cues[cues.length - 1];
  if (lastSpeech && finalRest?.value === "X" && finalRest.end - finalRest.start < 0.05) {
    issues.push({
      code: "rest-too-short",
      detail: "The rounded shape holds until 2.39 s and the relaxed rest is only the last 0.01 s.",
    });
  }
  return issues;
}

const EMPTY_CHEFF_RIG: FacialRig = {
  characterId: CHEFF_PUNCHLINE.characterId,
  characterVersion: "punchline-isolate-v1",
  referenceId: "cheff-isolate-362x520",
  variantId: "approved-toque-apron",
  pose: "threeQuarterLeft",
  poseSupport: "untested",
  mouthAssetSetId: "",
  expressionSetId: "",
  preparationStatus: "missing",
  approvalStatus: "unapproved",
  calibration: "manual",
  generalTracking: false,
  frameWidth: CHEFF_PUNCHLINE.videoWidth,
  frameHeight: CHEFF_PUNCHLINE.videoHeight,
  anchors: {},
};

/**
 * Manual points on isolate frame 1.
 * The open cavity was measured from near-black pixels.
 * This is a fixed development crop, not automatic face tracking.
 */
export function cheffIsolateRig(): FacialRig {
  return withManualAnchors(EMPTY_CHEFF_RIG, {
    mouthLeft: { x: 127, y: 327 },
    mouthRight: { x: 184, y: 322 },
    upperLip: { x: 155, y: 312 },
    lowerLip: { x: 155, y: 340 },
    mouthOpen: { x: 158, y: 326 },
    teeth: { x: 150, y: 310 },
    tongue: { x: 152, y: 341 },
    jaw: { x: 156, y: 352 },
    chin: { x: 160, y: 368 },
    nose: { x: 168, y: 280 },
    cheekLeft: { x: 118, y: 330 },
    cheekRight: { x: 210, y: 320 },
    eyeLeft: { x: 140, y: 210 },
    eyeRight: { x: 210, y: 200 },
    eyelidLeft: { x: 140, y: 202 },
    eyelidRight: { x: 210, y: 192 },
    browLeft: { x: 142, y: 185 },
    browRight: { x: 214, y: 176 },
    faceOrientation: { x: 170, y: 230 },
    headRotation: { x: 190, y: 160 },
  });
}

/**
 * Same-frame inpaint on isolate frame 1.
 * The ellipse fill spun the cheek into a pinwheel and left the original smile visible.
 * That frame is not a mouth asset and is not published.
 */
export const CHEFF_NEUTRAL_MOUTH_PROBE = {
  method: "same-frame-feathered-ellipse",
  source: "isolate-frame-1",
  teethRemoved: false,
  doubleMouth: true,
  cheeksPreserved: false,
  nosePreserved: true,
  identityPreserved: false,
  publish: false,
} as const;

export function mouthCoverIsPublishable(probe: {
  teethRemoved: boolean;
  doubleMouth: boolean;
  cheeksPreserved: boolean;
  nosePreserved: boolean;
  identityPreserved: boolean;
}): boolean {
  return (
    probe.teethRemoved &&
    !probe.doubleMouth &&
    probe.cheeksPreserved &&
    probe.nosePreserved &&
    probe.identityPreserved
  );
}
