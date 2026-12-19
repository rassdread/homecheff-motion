/**
 * Vidu list rates used for the first comedy and for a customer estimate.
 * Official pricing page read again on 2026-12-19: https://platform.vidu.com/docs/overview/pricing
 * 1 credit = $0.005. Q3 Turbo image-to-video, 1080p, 13 credits per second.
 * Off-peak for this model is only offered when audio is true. This route keeps audio false.
 * Lip sync: 20 credits for every started 5 seconds.
 * This is a provider estimate, not an approved customer HC price.
 */

export const VIDU_CREDIT_USD = 0.005;
export const VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND = 13;
export const VIDU_LIPSYNC_CREDITS_PER_BLOCK = 20;
export const VIDU_LIPSYNC_BLOCK_SECONDS = 5;
/** Market quote on 2026-12-17: 1 USD = 0.9366 EUR. */
export const USD_TO_EUR_2026_12_17 = 0.9366;

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function usdToEur(usd: number): number {
  return round4(usd * USD_TO_EUR_2026_12_17);
}

export function q3Turbo1080Quote(seconds: number): { credits: number; usd: number; eur: number } {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 16) {
    throw new Error("Vidu Q3 Turbo duration must be a whole number from 1 to 16.");
  }
  const credits = seconds * VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND;
  const usd = round4(credits * VIDU_CREDIT_USD);
  return { credits, usd, eur: usdToEur(usd) };
}

export function viduLipsyncQuote(videoSeconds: number): { blocks: number; credits: number; usd: number; eur: number } {
  if (!(videoSeconds > 0)) throw new Error("duration");
  const blocks = Math.ceil(videoSeconds / VIDU_LIPSYNC_BLOCK_SECONDS);
  const credits = blocks * VIDU_LIPSYNC_CREDITS_PER_BLOCK;
  const usd = round4(credits * VIDU_CREDIT_USD);
  return { blocks, credits, usd, eur: usdToEur(usd) };
}
