/**
 * Gates the existing orchestrator can call later.
 * Native facial animation stays inactive until a pose has approved mouth assets.
 * This file does not start a job and does not add a second orchestrator.
 */

import type { RhubarbShape } from "@/server/facial/rhubarb-shapes";
import type { VisemeSample } from "@/server/facial/viseme-timeline";
import { cheffMouthPreparationQuote } from "@/server/facial/preparation-cost";

export type CharacterSpeechReadiness = {
  characterId: string;
  characterVersion: string;
  voiceId: string;
  approvedReference: boolean;
  mouthAssetsForPose: boolean;
  calibration: "missing" | "manual" | "automatic";
};

export type PreparationDecision = {
  speechReady: boolean;
  provider: "blocked" | "vidu" | "sync3";
  nativeAvailable: false;
  missing: string[];
  maxPreparationHc: number;
  showCustomerControl: false;
};

export function decideSpeechPreparation(input: {
  character: CharacterSpeechReadiness;
  preferredProvider: "native" | "vidu" | "sync3";
}): PreparationDecision {
  const missing: string[] = [];
  if (!input.character.approvedReference) missing.push("approved-reference");
  if (!input.character.voiceId) missing.push("voice");
  if (input.character.calibration === "missing") missing.push("calibration");
  if (!input.character.mouthAssetsForPose) missing.push("mouth-assets");
  const quote = cheffMouthPreparationQuote();
  const provider = input.preferredProvider === "native"
    ? "blocked"
    : input.preferredProvider === "sync3"
      ? "sync3"
      : "vidu";
  return {
    speechReady: false,
    provider,
    nativeAvailable: false,
    missing,
    maxPreparationHc: quote.separateImageCeilingHc,
    showCustomerControl: false,
  };
}

/** The listener keeps a closed rest. Speaker visemes are not copied onto them. */
export function protectListenerMouth(speaker: VisemeSample[]): VisemeSample[] {
  return speaker.map((sample) => ({
    ...sample,
    viseme: "X" satisfies RhubarbShape,
    openness: 0,
    jaw: 0,
    lipClosure: true,
    blendToward: null,
    blendWeight: 0,
    speaking: false,
    listening: sample.speaking || sample.listening,
  }));
}

export type RerenderPart =
  | "voice-interval"
  | "expression-interval"
  | "viseme-interval"
  | "body-motion"
  | "mouth-assets"
  | "full-video";

/**
 * "Make the last line more sarcastic and keep the rest" touches the last
 * voice and expression interval only. The Vidu body stays.
 */
export function selectiveRerenderPlan(instruction: string): { parts: RerenderPart[]; fullRegen: boolean } {
  const sarcasticLastLine = /sarcast/i.test(instruction) && /laatste|last line|rest/i.test(instruction);
  if (sarcasticLastLine) {
    return { parts: ["voice-interval", "expression-interval"], fullRegen: false };
  }
  return { parts: ["full-video"], fullRegen: true };
}

export type MultiSpeakerSlot = {
  characterId: string;
  characterVersion: string;
  voiceId: string;
  voiceModel: string;
  role: "speaker" | "listener";
};

/** Later joint proof. Not started. */
export const LATER_DIALOGUE_CAST: MultiSpeakerSlot[] = [
  {
    characterId: "rasta",
    characterVersion: "longer-dreadlocks",
    voiceId: "donovan-wilson",
    voiceModel: "eleven_v4",
    role: "listener",
  },
  {
    characterId: "cheff",
    characterVersion: "punchline-isolate-v1",
    voiceId: "victor",
    voiceModel: "eleven_v3",
    role: "speaker",
  },
];
