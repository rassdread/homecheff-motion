/**
 * Sound is offered per preset. Nothing here starts ElevenLabs, music or SFX.
 * Paid audio stays off until the customer asks for it.
 */

import { getAllMotionActionPresets } from "@/lib/motion-action-presets";
import type { MotionActionPreset } from "@/types/motion-action-presets";

export type PresetAudioAssessment = {
  presetId: string;
  benefitsFrom: string[];
  defaultBehavior: "offer" | "intentional_silence";
  paidByDefault: false;
  reusableBeforeGeneration: true;
};

export function assessPresetAudio(preset: MotionActionPreset): PresetAudioAssessment {
  const audio = preset.creativePlan?.audio;
  const benefits = new Set<string>();
  if (audio?.ambience) benefits.add("ambience");
  if ((audio?.sfx.length ?? 0) > 0) benefits.add("sfx");
  if (audio?.music) benefits.add("music");
  if (audio?.personalizedName) benefits.add("personalized_name");

  const fit = preset.creativePlan?.inputFit;
  const quiet = fit === "logo" || preset.creativePlan?.resultKind === "camera";
  if (!quiet && benefits.size === 0) {
    if (fit === "product" || preset.category === "business") benefits.add("music");
    else if (preset.category === "comedy" || preset.id.includes("podcast") || preset.id.includes("interview")) {
      benefits.add("speech");
    } else benefits.add("ambience");
  }

  return {
    presetId: preset.id,
    benefitsFrom: [...benefits],
    defaultBehavior: benefits.size === 0 ? "intentional_silence" : "offer",
    paidByDefault: false,
    reusableBeforeGeneration: true,
  };
}

export function listPresetAudioAssessments(): PresetAudioAssessment[] {
  return getAllMotionActionPresets().map(assessPresetAudio);
}
