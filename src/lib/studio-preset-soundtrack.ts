/**
 * Catalog soundtrack for a one-photo preset.
 * Uses already admitted Free Music masters and original Studio effects.
 * No new music or SFX generation. Safe to import from the customer UI.
 */

import { getMotionActionPreset, isMotionActionPresetId } from "@/lib/motion-action-presets";

export type PresetSfxCue = {
  file: "whoosh.wav" | "impact.wav";
  startSeconds: number;
  durationSeconds: number;
  volume: number;
};

export type PresetSoundtrack = {
  musicTrackId: string;
  ambientTrackId: string | null;
  sfx: PresetSfxCue[];
};

const MUSIC_BY_CATEGORY: Record<string, string> = {
  sports: "fm_oga_battle_theme_a",
  dance: "fm_oga_happy_clappy_loop",
  comedy: "fm_oga_funked_up",
  adventure: "fm_oga_adventure_time",
  business: "fm_oga_great_labyrinth_mintodog_jonathan_shaw",
};

const NATURE_ENV = /forest|garden|beach|mountain|nature|outdoor|park|trail|summit|snow|tuin|strand|berg/i;

export function selectPresetSoundtrack(presetId: string): PresetSoundtrack | null {
  if (!isMotionActionPresetId(presetId)) return null;
  const preset = getMotionActionPreset(presetId);
  if (!preset) return null;
  const musicTrackId = MUSIC_BY_CATEGORY[preset.category] ?? "fm_oga_adventure_time";
  const nature = NATURE_ENV.test(`${preset.sceneSettings.environment} ${preset.sceneSettings.backgroundPrompt}`);
  const ambientTrackId = nature ? "fm_oga_forest_ambience" : null;
  const sfx: PresetSfxCue[] = [];
  if (preset.category === "sports") {
    sfx.push({ file: "impact.wav", startSeconds: 0.18, durationSeconds: 0.7, volume: 0.55 });
  } else if (preset.category === "adventure" || preset.motionMode === "cinematic" || preset.motionMode === "entrance") {
    sfx.push({ file: "whoosh.wav", startSeconds: 0.12, durationSeconds: 0.55, volume: 0.48 });
  } else if (preset.sfxSuggestions.length) {
    sfx.push({ file: "whoosh.wav", startSeconds: 0.16, durationSeconds: 0.55, volume: 0.42 });
  }
  return { musicTrackId, ambientTrackId, sfx };
}

export function presetSoundtrackSfxPath(file: PresetSfxCue["file"]): string {
  return `public/studio/sfx/cinematic/${file}`;
}
