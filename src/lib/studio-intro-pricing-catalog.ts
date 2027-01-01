/**
 * Prepared introduction catalog for fase 5.67C.
 * Live debit still uses STUDIO_NL_HC_ACTION_TARGETS.
 * STUDIO_INTRO_PRICING_V567C stays off until owner activation.
 */

import { STUDIO_NL_HC_ACTION_TARGETS, STUDIO_NL_TARGET_CATALOG } from "@/lib/studio-nl-b2c-catalog";
import { STUDIO_HC_PACK_CATALOG } from "@/lib/studio-hc-pack-catalog";

export const INTRO_PRICING_FLAG = "STUDIO_INTRO_PRICING_V567C";
export const INTRO_PRICING_PUBLIC_FLAG = "NEXT_PUBLIC_STUDIO_INTRO_PRICING_V567C";

export const INTRO_PRICING_ACTIVE = false;

function introFlagOn(value: string | undefined): boolean {
  return value === "on" || value === "1";
}

/** Proposed 5.67B rates. Monthly 30% holds. Annual full video use does not. */
export const STUDIO_PROPOSED_INTRO_HC = {
  image_generation: 8,
  motion_render_5s_720p_turbo: 60,
  motion_render_5s_1080p_turbo: 62,
  lipsync_5s: 20,
  lipsync_talking_avatar: 100,
  voice_generation: 8,
  music_generation: 22,
  sfx_generation: 11,
  voice_clone: 250,
  premium_vision_analysis: 8,
  montage_local: 0,
  language_version_local: 0,
  character_reuse: 0,
} as const;

/**
 * Definitive introduction rates that keep 30% contribution
 * when a yearly plan delivers 12 monthly grants and Studio uses
 * the 20% action discount on full 1080p consumption.
 */
export const STUDIO_INTRO_HC_CATALOG = {
  image_generation: 8,
  scene_generation: 8,
  character_generation: 8,
  location_generation: 8,
  prop_generation: 8,
  world_generation: 8,
  image_repair: 8,
  motion_render_5s_720p_turbo: 55,
  motion_render_5s_1080p_turbo: 62,
  motion_render_8s_1080p_turbo: 79,
  motion_render_10s_720p_turbo: 110,
  motion_render_10s_1080p_turbo: 124,
  photo_to_video_5s_1080p: 62,
  animation_5s_1080p: 62,
  character_image: 8,
  character_reuse: 0,
  lipsync_5s: 20,
  lipsync_repair_5s: 20,
  lipsync_talking_avatar: 118,
  voice_generation: 8,
  music_generation: 22,
  sfx_generation: 11,
  voice_clone: 250,
  premium_vision_analysis: 8,
  montage_local: 0,
  language_version_local: 0,
  scene_repair_image: 8,
  scene_repair_motion_5s_1080p: 62,
  /** Registry $0.02, 65% contribution on the 1000 HC pack. */
  storyboard_generation: 4,
  /** Published high-portrait edit $0.165, 30% contribution floor. */
  image_edit: 14,
  publish_photo_story: 0,
  publish_slideshow: 0,
  publish_voice_message: 0,
  publish_poster_export: 0,
  publish_mp4_export: 0,
  /** Same OpenAI analysis class as premium vision. */
  ai_analysis: 8,
  /** OpenAI image render after separately billed premium analysis. */
  fusion_render: 8,
  /** Wrapper only. The hold is the sum of already priced production steps. */
  studio_orchestrator_production: 0,
  /** Registry $0.02, 65% contribution on the 1000 HC pack. */
  subtitle_transcription: 4,
  /** Registry $0.05 OpenAI translation, 65% contribution. Local rerender stays 0. */
  translation_export: 9,
  /** Registry $0.06 Replicate segmentation, 30% contribution floor. */
  transformation_session: 6,
  /** Included in the existing AI chat budget. No extra HC. */
  assistant_interpret: 0,
  /** Inventory $0.012 OpenAI/Google OCR, 65% contribution. */
  ocr_scan: 3,
} as const;

export const STUDIO_INTRO_PRESET_HC: Record<string, number> = {
  goal_celebration: 264,
  stadium_entrance: 264,
  championship_celebration: 264,
  basketball_dunk_celebration: 264,
  snowboard_jump: 264,
  skateboard_trick: 264,
  cycling_finish: 264,
  moonwalk: 264,
  stage_performance: 275,
  fashion_runway: 264,
  fans_recognize_me: 264,
  red_carpet_moment: 264,
  street_interview: 287,
  beach_comedy_scene: 264,
  hero_entrance: 264,
  sports_car_arrival: 264,
  mountain_summit: 264,
  city_sprint: 264,
  score_goal: 264,
  free_kick: 264,
  penalty_kick: 264,
  goalkeeper_save: 261,
  team_celebration: 261,
  high_five: 261,
  handshake: 261,
  group_photo: 261,
  award_ceremony: 275,
  press_conference: 275,
  podcast_clip: 275,
  concert_moment: 261,
  cooking_tutorial: 275,
  restaurant_service: 275,
  gardening_activity: 261,
  market_vendor: 261,
  shopping_trip: 261,
  walking_city: 261,
  influencer_reel: 261,
  vlog_intro: 261,
  creator_intro: 261,
  product_unboxing: 261,
  product_launch: 275,
  product_showcase: 261,
  brand_reveal: 261,
  business_presentation: 275,
  startup_pitch: 275,
  conference_speaker: 261,
  networking_event: 261,
  mascot_introduction: 261,
  mascot_greeting: 261,
  mascot_celebration: 261,
  mascot_presentation: 261,
  mascot_commercial: 275,
  superhero_landing: 261,
  festival_appearance: 261,
  travel_vlog: 261,
  airport_arrival: 261,
  luxury_entrance: 261,
  photoshoot: 261,
  wedding_entrance: 261,
  birthday_celebration: 261,
  graduation_moment: 261,
  fitness_workout: 261,
  running_challenge: 261,
  boxing_entrance: 261,
  training_montage: 261,
  dance_challenge: 261,
  tiktok_trend: 261,
  "business-product-ad": 21,
  "business-location": 21,
  "business-series-guest": 0,
};

export function introPricingIsActive(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): boolean {
  if (introFlagOn(env[INTRO_PRICING_FLAG]) || introFlagOn(env[INTRO_PRICING_PUBLIC_FLAG])) return true;
  // Client bundles only inline a static NEXT_PUBLIC read. Keep the server flag authoritative.
  if (env === process.env) return introFlagOn(process.env.NEXT_PUBLIC_STUDIO_INTRO_PRICING_V567C);
  return false;
}

export function liveActionCatalogUnchanged(): boolean {
  return (
    STUDIO_NL_HC_ACTION_TARGETS.image_generation === 12 &&
    STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo === 80 &&
    STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar === 100 &&
    STUDIO_NL_TARGET_CATALOG.creator.grossConsumerPriceEur === 15 &&
    STUDIO_NL_TARGET_CATALOG.pro.grossConsumerPriceEur === 29 &&
    STUDIO_NL_TARGET_CATALOG.studio.grossConsumerPriceEur === 79 &&
    STUDIO_NL_TARGET_CATALOG.creator.monthlyHcGrant === 900 &&
    STUDIO_NL_TARGET_CATALOG.pro.monthlyHcGrant === 1800 &&
    STUDIO_NL_TARGET_CATALOG.studio.monthlyHcGrant === 5000 &&
    STUDIO_HC_PACK_CATALOG.length === 4
  );
}

export function introPresetHc(presetId: string): number | null {
  if (!(presetId in STUDIO_INTRO_PRESET_HC)) return null;
  return STUDIO_INTRO_PRESET_HC[presetId] ?? null;
}

export function talkingAvatarBundleHc(): number {
  return (
    STUDIO_INTRO_HC_CATALOG.image_generation +
    STUDIO_INTRO_HC_CATALOG.voice_generation +
    STUDIO_INTRO_HC_CATALOG.motion_render_5s_1080p_turbo +
    STUDIO_INTRO_HC_CATALOG.lipsync_5s
  );
}
