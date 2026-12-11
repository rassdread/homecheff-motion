/**
 * Official ElevenLabs list prices versus the locked HC catalog.
 * A variable provider cost does not create a new HC price: net revenue per HC
 * is still unconfirmed while VAT is with the accountant.
 */

import { estimateElevenLabsTtsCostUsd } from "@/lib/studio-cost-estimates";
import { STUDIO_HC_PACK_CATALOG } from "@/lib/studio-hc-pack-catalog";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import {
  PRICING_EUR_TO_USD,
  TARGET_GROSS_MARGIN,
} from "@/lib/studio-production-pricing-observed";

/** ElevenAPI pricing page, 11 Dec 2026. Music is $0.15 per minute, not per request. */
export const ELEVENLABS_MUSIC_USD_PER_MINUTE = 0.15;

/** Separate ElevenLabs finetune. Not included in a normal generation. */
export const ELEVENLABS_MUSIC_FINETUNE_USD = 1.5;

export type LockedAudioQuote = {
  providerUsd: number;
  lockedHc: number;
  chargeHc: number | null;
  decision: "locked_catalog" | "locked_price_below_variable_cost";
  netTariff: "not_activated";
  netReason: "vat_net_unconfirmed";
  marginBasis: "gross_worst_pack";
  targetGrossMargin: number;
  /** A purchased or generated track is not licensed for other HomeCheff accounts. */
  platformRedistribution: "not_granted";
};

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** Lowest gross euro per HC across the live pack catalog. This is not ex-VAT. */
export function worstGrossEurPerHc(): number {
  const rates = STUDIO_HC_PACK_CATALOG.map((pack) => pack.priceEur / pack.hcGrant);
  return Math.min(...rates);
}

/** Provider USD that the locked HC still covers at the existing 65% gross-margin rule. */
export function maxProviderUsdForLockedHc(hc: number): number {
  const revenueUsd = hc * worstGrossEurPerHc() * PRICING_EUR_TO_USD;
  return round4(revenueUsd * (1 - TARGET_GROSS_MARGIN));
}

function quoteAgainstLockedHc(providerUsd: number, lockedHc: number): LockedAudioQuote {
  const covered = providerUsd <= maxProviderUsdForLockedHc(lockedHc) + 0.0000001;
  return {
    providerUsd,
    lockedHc,
    chargeHc: covered ? lockedHc : null,
    decision: covered ? "locked_catalog" : "locked_price_below_variable_cost",
    netTariff: "not_activated",
    netReason: "vat_net_unconfirmed",
    marginBasis: "gross_worst_pack",
    targetGrossMargin: TARGET_GROSS_MARGIN,
    platformRedistribution: "not_granted",
  };
}

export function quoteLockedSpeechCharge(input: {
  characterCount: number;
  modelId?: string | null;
  variants?: number;
}): LockedAudioQuote {
  const variants = Math.max(1, Math.round(input.variants ?? 1));
  const one = estimateElevenLabsTtsCostUsd({
    characterCount: Math.max(0, input.characterCount),
    modelId: input.modelId ?? undefined,
  });
  return quoteAgainstLockedHc(
    round4(one * variants),
    STUDIO_NL_HC_ACTION_TARGETS.voice_generation
  );
}

export function quoteLockedMusicCharge(input: {
  durationSeconds: number;
  variants?: number;
  finetune?: boolean;
}): LockedAudioQuote {
  const seconds = Math.min(300, Math.max(0, input.durationSeconds));
  const variants = Math.max(1, Math.round(input.variants ?? 1));
  const providerUsd = round4(
    (seconds / 60) * variants * ELEVENLABS_MUSIC_USD_PER_MINUTE +
      (input.finetune ? ELEVENLABS_MUSIC_FINETUNE_USD : 0)
  );
  const quote = quoteAgainstLockedHc(providerUsd, STUDIO_NL_HC_ACTION_TARGETS.music_generation);
  if (input.finetune) {
    return { ...quote, chargeHc: null, decision: "locked_price_below_variable_cost" };
  }
  return quote;
}
