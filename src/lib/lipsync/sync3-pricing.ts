/**
 * Published sync-3 rates. Not a customer tariff.
 * Hobbyist and Creator: $0.133 per second at 25 fps.
 * Billing follows output frames, so another frame rate scales linearly.
 */

import { usdToCredits } from "@/lib/studio-credit-constants";

export const SYNC3_USD_PER_SECOND_AT_25_FPS = 0.133;
export const SYNC3_USD_PER_FRAME = SYNC3_USD_PER_SECOND_AT_25_FPS / 25;

/** Vidu lip-sync: 20 credits per 5 seconds, $0.005 per credit. */
export const VIDU_LIPSYNC_USD_PER_5_SECONDS = 0.1;

export function estimateSync3Usd(input: { durationSeconds: number; framesPerSecond: number }): number {
  const frames = input.durationSeconds * input.framesPerSecond;
  return Math.round(frames * SYNC3_USD_PER_FRAME * 10000) / 10000;
}

/** Existing margin: 2.5× provider USD, converted at $0.005 per HC. Not activated. */
export function proposeSync3Hc(input: { durationSeconds: number; framesPerSecond: number }): number {
  return usdToCredits(estimateSync3Usd(input));
}

export function estimateViduLipsyncUsd(durationSeconds: number): number {
  const blocks = Math.ceil(durationSeconds / 5);
  return Math.round(blocks * VIDU_LIPSYNC_USD_PER_5_SECONDS * 100) / 100;
}
