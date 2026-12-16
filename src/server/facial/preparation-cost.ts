/**
 * Preparation quote for the CHEFF punchline.
 * Uses the existing image_generation row. It does not add a tariff.
 */

import { STUDIO_NL_HC_ACTION_TARGETS, STUDIO_NL_TARGET_CATALOG } from "@/lib/studio-nl-b2c-catalog";
import { COMEDY_STILL_PROVIDER_USD } from "@/lib/studio-comedy-sources";
import { USD_PER_CREDIT } from "@/lib/studio-credit-constants";
import {
  estimateSync3Usd,
  estimateViduLipsyncUsd,
  proposeSync3Hc,
} from "@/lib/lipsync/sync3-pricing";
import { CHEFF_PUNCHLINE, CHEFF_PUNCHLINE_USED_SHAPES } from "@/server/facial/cheff-punchline";

export type MoneyUnknown = number | "UNKNOWN";

export type MouthPreparationQuote = {
  catalogAction: "image_generation";
  newTariff: false;
  shapesRequired: number;
  shapesUnusedThisLine: readonly ["G", "H"];
  perImageHc: number;
  /** One generation might hold every shape. That has not been tested. */
  sheetAttemptHc: number;
  sheetQuality: "UNKNOWN";
  /** Ceiling if each required shape needs its own existing still price. */
  separateImageCeilingHc: number;
  providerUsdPerImage: number;
  providerUsdAtCeiling: number;
  existingClosedMouthReusable: false;
  anglesIncluded: 1;
  otherAnglesIncluded: false;
};

export function cheffMouthPreparationQuote(): MouthPreparationQuote {
  const perImageHc = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
  const shapesRequired = CHEFF_PUNCHLINE_USED_SHAPES.length;
  return {
    catalogAction: "image_generation",
    newTariff: false,
    shapesRequired,
    shapesUnusedThisLine: ["G", "H"],
    perImageHc,
    sheetAttemptHc: perImageHc,
    sheetQuality: "UNKNOWN",
    separateImageCeilingHc: perImageHc * shapesRequired,
    providerUsdPerImage: COMEDY_STILL_PROVIDER_USD,
    providerUsdAtCeiling: Math.round(COMEDY_STILL_PROVIDER_USD * shapesRequired * 1000) / 1000,
    existingClosedMouthReusable: false,
    anglesIncluded: 1,
    otherAnglesIncluded: false,
  };
}

export type SpokenSecondComparison = {
  durationSeconds: number;
  viduCustomerHc: number;
  viduProviderUsd: number;
  sync3CustomerHcIfProposed: number;
  sync3ProviderUsd: number;
  nativeProviderUsd: number;
  nativeCustomerHcActive: 0;
  hybridProviderUsdAfterPreparation: number;
  cpuEuro: "UNKNOWN";
  ram: "UNKNOWN";
};

/** Existing catalog and published provider rates. Native has no active customer price. */
export function spokenSecondComparison(): SpokenSecondComparison {
  const durationSeconds = CHEFF_PUNCHLINE.audioSeconds;
  const framesPerSecond = CHEFF_PUNCHLINE.framesPerSecond;
  return {
    durationSeconds,
    viduCustomerHc: STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar,
    viduProviderUsd: estimateViduLipsyncUsd(durationSeconds),
    sync3CustomerHcIfProposed: proposeSync3Hc({ durationSeconds, framesPerSecond }),
    sync3ProviderUsd: estimateSync3Usd({ durationSeconds, framesPerSecond }),
    nativeProviderUsd: 0,
    nativeCustomerHcActive: 0,
    hybridProviderUsdAfterPreparation: 0,
    cpuEuro: "UNKNOWN",
    ram: "UNKNOWN",
  };
}

export type VolumeScenario = {
  videos: number;
  preparationHcCeiling: number;
  viduCustomerHc: number;
  sync3ProposedCustomerHc: number;
  nativeProviderUsd: number;
  nativeInfrastructureEuro: "UNKNOWN";
  receivedRevenueEuro: "UNKNOWN";
};

export function volumeScenario(videos: number): VolumeScenario {
  const quote = cheffMouthPreparationQuote();
  const once = spokenSecondComparison();
  return {
    videos,
    preparationHcCeiling: quote.separateImageCeilingHc,
    viduCustomerHc: once.viduCustomerHc * videos,
    sync3ProposedCustomerHc: once.sync3CustomerHcIfProposed * videos,
    nativeProviderUsd: 0,
    nativeInfrastructureEuro: "UNKNOWN",
    receivedRevenueEuro: "UNKNOWN",
  };
}

/** Creator plan grant, used only to show retail value. Not a new price. */
export function creatorEuroPerHc(): number {
  const plan = STUDIO_NL_TARGET_CATALOG.creator;
  return plan.grossConsumerPriceEur / plan.monthlyHcGrant;
}

export function ceilingRetailEuro(): number {
  return Math.round(cheffMouthPreparationQuote().separateImageCeilingHc * creatorEuroPerHc() * 100) / 100;
}

export function ceilingInternalUsd(): number {
  return cheffMouthPreparationQuote().separateImageCeilingHc * USD_PER_CREDIT;
}

/**
 * A new spoken line can reuse the mouth set.
 * Voice uses the existing voice_generation row. Per-second voice price is not in that row.
 */
export function recurringAfterPreparation(): {
  mouthProviderUsdPerSecond: 0;
  newVoiceHcPerGeneration: number;
  newLanguageReusesMouthShapes: true;
  perSecondVoiceHc: "UNKNOWN";
  selectiveVoiceHc: number;
} {
  return {
    mouthProviderUsdPerSecond: 0,
    newVoiceHcPerGeneration: STUDIO_NL_HC_ACTION_TARGETS.voice_generation,
    newLanguageReusesMouthShapes: true,
    perSecondVoiceHc: "UNKNOWN",
    selectiveVoiceHc: STUDIO_NL_HC_ACTION_TARGETS.voice_generation,
  };
}
