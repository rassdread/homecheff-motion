/**
 * Client-safe music price quotes.
 * Ledger and filesystem budget checks stay in studio-fase511-music-budget.
 */

import { ELEVENLABS_MUSIC_USD_PER_MINUTE } from "@/lib/elevenlabs-audio-pricing";

export const MUSIC_GENERATION_BUDGET_USD = 0.5;
export const FASE511_MAX_PAID_MUSIC_GENERATIONS = 3;
export const FASE511_VARIANT_SECONDS = 42;

export function estimatedMusicUsd(durationSeconds: number, variants = 1): number {
  return Math.round(((Math.max(0, durationSeconds) / 60) * variants * ELEVENLABS_MUSIC_USD_PER_MINUTE) * 10000) / 10000;
}
