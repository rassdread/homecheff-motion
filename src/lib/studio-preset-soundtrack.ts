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

const MUSIC_BY_CATEGORY: Record<string, string[]> = {
  sports: ["fm_oga_battle_theme_a", "fm_oga_battle_theme_0", "fm_oga_determination"],
  dance: ["fm_oga_funked_up", "fm_oga_bossa_nova", "fm_oga_go_lucky"],
  comedy: ["fm_oga_funked_up", "fm_oga_happy_clappy_loop"],
  adventure: ["fm_oga_adventure_time", "fm_oga_alone"],
  business: ["fm_oga_great_labyrinth_mintodog_jonathan_shaw", "fm_oga_glowsphere"],
};

const MUSIC_BY_PRESET: Record<string, string[]> = {
  goal_celebration: ["fm_oga_battle_theme_a", "fm_oga_battle_theme_0", "fm_oga_determination"],
  championship_celebration: ["fm_oga_battle_theme_a", "fm_oga_determination"],
  team_celebration: ["fm_oga_battle_theme_0", "fm_oga_determination"],
  stadium_entrance: ["fm_oga_battle_theme_a", "fm_oga_high_alert"],
  skateboard_trick: ["fm_oga_funked_up", "fm_oga_dark_alleys_dark_times", "fm_oga_high_alert"],
  snowboard_jump: ["fm_oga_energetic_electro_tune", "fm_oga_cyberpunk_moonlight_sonata", "fm_oga_determined_to_fly"],
  basketball_dunk_celebration: ["fm_oga_battle_theme_0", "fm_oga_high_alert", "fm_oga_determination"],
  cycling_finish: ["fm_oga_determination", "fm_oga_determined_to_fly"],
  moonwalk: ["fm_oga_funked_up", "fm_oga_bossa_nova", "fm_oga_go_lucky"],
  stage_performance: ["fm_oga_funked_up", "fm_oga_go_lucky"],
  dance_challenge: ["fm_oga_funked_up", "fm_oga_happy_clappy_loop"],
  concert_moment: ["fm_oga_go_lucky", "fm_oga_funked_up"],
  tiktok_trend: ["fm_oga_funked_up", "fm_oga_go_lucky"],
  fashion_runway: ["fm_oga_glowsphere", "fm_oga_great_labyrinth_mintodog_jonathan_shaw"],
  red_carpet_moment: ["fm_oga_glowsphere", "fm_oga_alone"],
  mountain_summit: ["fm_oga_adventure_time", "fm_oga_alone"],
};

const NATURE_ENV = /forest|garden|beach|mountain|nature|trail|summit|snow|tuin|strand|berg/i;

function pickTrack(pool: string[], key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length] ?? pool[0]!;
}

export function selectPresetSoundtrack(presetId: string, actionId?: string | null): PresetSoundtrack | null {
  if (!isMotionActionPresetId(presetId)) return null;
  const preset = getMotionActionPreset(presetId);
  if (!preset) return null;
  const pool = MUSIC_BY_PRESET[presetId] ?? MUSIC_BY_CATEGORY[preset.category] ?? ["fm_oga_adventure_time"];
  const musicTrackId = (presetId === "goal_celebration" || presetId === "score_goal") && !actionId
    ? "fm_oga_battle_theme_a"
    : pickTrack(pool, `${presetId}:${actionId ?? "default"}`);
  const nature = NATURE_ENV.test(`${preset.sceneSettings.environment} ${preset.sceneSettings.backgroundPrompt}`)
    && presetId !== "skateboard_trick";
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
