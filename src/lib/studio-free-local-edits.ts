/**
 * Local Studio edits that do not start a new paid provider generation.
 * Infrastructure still has a small render and storage cost.
 */

export const FREE_WITHOUT_EXTRA_HC = [
  "upload_own_photo",
  "upload_own_video",
  "text_on_existing_image",
  "change_font",
  "change_text_color",
  "change_text_position",
  "edit_existing_subtitles",
  "replace_existing_text",
  "edit_existing_end_card",
  "add_own_logo",
  "add_existing_music",
  "upload_own_allowed_music",
  "choose_internal_library_music",
  "change_music_volume",
  "change_ducking",
  "use_existing_sfx",
  "standard_transitions",
  "simple_zoom_pan",
  "simple_montage",
  "reorder_scenes",
  "trim_existing_scene",
  "reuse_existing_material",
  "redownload_existing_video",
  "adjust_voice_pitch_locally",
  "adjust_speech_tempo_locally",
  "save_character_profile",
] as const;

export type FreeWithoutExtraHc = (typeof FREE_WITHOUT_EXTRA_HC)[number];

export function isFreeWithoutExtraHc(action: string): action is FreeWithoutExtraHc {
  return (FREE_WITHOUT_EXTRA_HC as readonly string[]).includes(action);
}

export const LOCAL_EDIT_INFRA_USD = {
  textOrSubtitleRerender: 0.004,
  localMontageMinute: 0.006,
  storageGbMonth: 0.023,
  downloadGb: 0.09,
} as const;
