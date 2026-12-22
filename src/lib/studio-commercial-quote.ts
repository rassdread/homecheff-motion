/**
 * Proposal quotes for Studio presets.
 * One function prices a preset card, a template and a adjusted brief.
 * STUDIO_COMMERCIAL_QUOTE_V545 must be "on" before any of these figures
 * replace a live debit. The default is off.
 */

import { getAllMotionActionPresets } from "@/lib/motion-action-presets";
import { STUDIO_HC_PACK_CATALOG } from "@/lib/studio-hc-pack-catalog";
import { PRICING_EUR_TO_USD } from "@/lib/studio-production-pricing-observed";
import { buildPresetProductionContext } from "@/lib/studio-preset-production-context";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { STUDIO_NL_TARGET_CATALOG } from "@/lib/studio-nl-b2c-catalog";
import { OFFICIAL_PLAN_STORAGE_GB } from "@/lib/studio-subscription-storage";
import type { MotionActionPreset } from "@/types/motion-action-presets";

export const COMMERCIAL_QUOTE_FLAG = "STUDIO_COMMERCIAL_QUOTE_V545";
export const TARGET_NET_MARGIN = 0.65;
export const NL_VAT_RATE = 0.21;
/** Card estimate. Not an invoice rate. */
export const STRIPE_PERCENT_OF_CHARGE = 0.015;
export const STRIPE_FIXED_EUR = 0.25;

/** Extra failed attempts divided by successful outputs. Not the share of all requests. */
export const REGEN_EXTRA_ON_SUCCESS = {
  image: { optimistic: 0, realistic: 14 / 16, conservative: 1, source: "one HomeCheff plate sample, 14 extra on 16 used plates" },
  animation: { optimistic: 0, realistic: 0.08, conservative: 0.25, source: "realistic uses the existing 8% buffer, not a counted failure rate" },
  lipsync: { optimistic: 0, realistic: 1 / 10, conservative: 0.25, source: "fase 5.15 ledger: 1 extra shot on 10 used shots" },
} as const;

const IMAGE_USD = 0.04;
const ANIMATION_USD_PER_SCENE = 0.15;
const LIPSYNC_USD = 0.1;
const VOICE_USD_PER_CHAR = 0.08 / 1000;
const MUSIC_AI_USD = 0.105;
const SFX_USD = 0.02;
const QC_USD_PER_SCENE = 0.015;
const RENDER_USD = 0.02;
const STORAGE_USD = 0.001;

const SPEAKING = new Set([
  "street_interview",
  "press_conference",
  "podcast_clip",
  "cooking_tutorial",
  "business_presentation",
  "startup_pitch",
  "award_ceremony",
  "mascot_commercial",
  "product_launch",
  "restaurant_service",
]);

export type QuoteScenario = "optimistic" | "realistic" | "conservative";
export type MusicSource = "none" | "library" | "ai";

export type ProductionQuoteInput = {
  id: string;
  name: string;
  category: string;
  audience: string;
  uploads: number;
  generatedImages: number;
  reusedImages: number;
  scenes: number;
  durationSeconds: number;
  animationScenes: number;
  lipsyncShots: number;
  voiceCharacters: number;
  music: MusicSource;
  sfx: boolean;
  reuseVoice?: boolean;
  reuseMusic?: boolean;
  quality?: "standard" | "high";
  subscription?: "none" | "creator" | "pro" | "studio";
};

export type PricedQuote = {
  id: string;
  name: string;
  category: string;
  audience: string;
  uploads: number;
  generatedImages: number;
  reusedImages: number;
  scenes: number;
  durationSeconds: number;
  animationSeconds: number;
  lipsyncShots: number;
  voiceCharacters: number;
  music: MusicSource;
  sfx: boolean;
  qcChecks: number;
  baseUsd: number;
  realisticUsd: number;
  conservativeUsd: number;
  advisedHc: number;
  indicativeEur: number;
  marginAtReferencePack: number;
  marginAtStudioGrant: number;
  reuseSavingUsd: number;
  subscription: string;
  lossMakingOnStudioGrant: boolean;
  active: false;
};

export function commercialQuoteIsActive(): boolean {
  return process.env[COMMERCIAL_QUOTE_FLAG] === "on";
}

export function usdToEur(usd: number): number {
  return usd / PRICING_EUR_TO_USD;
}

export function exVatEurPerHc(priceEur: number, hc: number): number {
  if (hc <= 0) return 0;
  return priceEur / (1 + NL_VAT_RATE) / hc;
}

export function referencePack() {
  return STUDIO_HC_PACK_CATALOG.find((pack) => pack.hcGrant === 1000) ?? STUDIO_HC_PACK_CATALOG[0];
}

export function netExVatForMargin(cogsUsd: number): number {
  if (cogsUsd <= 0) return 0;
  const need = usdToEur(cogsUsd) / (1 - TARGET_NET_MARGIN);
  const stripeOnNet = STRIPE_PERCENT_OF_CHARGE * (1 + NL_VAT_RATE);
  return (need + STRIPE_FIXED_EUR) / (1 - stripeOnNet);
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function scenarioUsd(input: ProductionQuoteInput, scenario: QuoteScenario): { base: number; total: number } {
  if (
    input.scenes === 0 &&
    input.generatedImages === 0 &&
    input.animationScenes === 0 &&
    input.lipsyncShots === 0 &&
    input.voiceCharacters === 0
  ) {
    return { base: 0, total: 0 };
  }
  const quality = input.quality === "high" ? 1.5 : 1;
  const images = input.generatedImages * IMAGE_USD;
  const animation = input.animationScenes * ANIMATION_USD_PER_SCENE * quality;
  const lipsync = input.lipsyncShots * LIPSYNC_USD;
  const voice = input.reuseVoice ? 0 : input.voiceCharacters * VOICE_USD_PER_CHAR;
  const music = input.reuseMusic || input.music !== "ai" ? 0 : MUSIC_AI_USD;
  const sfx = input.sfx ? SFX_USD : 0;
  const qc = input.scenes * QC_USD_PER_SCENE;
  const infra = RENDER_USD + STORAGE_USD;
  const base = images + animation + lipsync + voice + music + sfx + qc + infra;
  const extra =
    images * REGEN_EXTRA_ON_SUCCESS.image[scenario] +
    animation * REGEN_EXTRA_ON_SUCCESS.animation[scenario] +
    lipsync * REGEN_EXTRA_ON_SUCCESS.lipsync[scenario];
  return { base, total: base + extra };
}

export function quoteProduction(input: ProductionQuoteInput, scenario: QuoteScenario = "realistic"): PricedQuote {
  const realistic = scenarioUsd(input, "realistic");
  const conservative = scenarioUsd(input, "conservative");
  const chosen = scenario === "realistic" ? realistic : scenarioUsd(input, scenario);
  const pack = referencePack();
  const packYield = exVatEurPerHc(pack.priceEur, pack.hcGrant);
  const studio = STUDIO_NL_TARGET_CATALOG.studio;
  const studioYield = exVatEurPerHc(studio.grossConsumerPriceEur, studio.monthlyHcGrant);
  const net = netExVatForMargin(chosen.total);
  const advisedHc = net <= 0 ? 0 : Math.max(1, Math.ceil(net / packYield));
  const packRevenue = advisedHc * packYield;
  const studioRevenue = advisedHc * studioYield;
  const cogsEur = usdToEur(chosen.total);
  const marginAtReferencePack = packRevenue <= 0 ? 0 : (packRevenue - cogsEur) / packRevenue;
  const marginAtStudioGrant = studioRevenue <= 0 ? 0 : (studioRevenue - cogsEur) / studioRevenue;
  const withoutReuse = scenarioUsd({ ...input, reusedImages: 0, generatedImages: input.generatedImages + input.reusedImages, reuseVoice: false, reuseMusic: false }, "realistic");
  return {
    id: input.id,
    name: input.name,
    category: input.category,
    audience: input.audience,
    uploads: input.uploads,
    generatedImages: input.generatedImages,
    reusedImages: input.reusedImages,
    scenes: input.scenes,
    durationSeconds: input.durationSeconds,
    animationSeconds: input.animationScenes * 4,
    lipsyncShots: input.lipsyncShots,
    voiceCharacters: input.voiceCharacters,
    music: input.music,
    sfx: input.sfx,
    qcChecks: input.scenes,
    baseUsd: round4(realistic.base),
    realisticUsd: round4(realistic.total),
    conservativeUsd: round4(conservative.total),
    advisedHc,
    indicativeEur: round4(net * (1 + NL_VAT_RATE)),
    marginAtReferencePack: round4(marginAtReferencePack),
    marginAtStudioGrant: round4(marginAtStudioGrant),
    reuseSavingUsd: round4(Math.max(0, withoutReuse.total - realistic.total)),
    subscription: input.subscription ?? "none",
    lossMakingOnStudioGrant: marginAtStudioGrant < 0,
    active: false,
  };
}

function audience(category: string): string {
  if (category === "sports") return "Sporters en supporters";
  if (category === "comedy") return "Makers van korte humor";
  if (category === "business") return "Ondernemers";
  if (category === "dance") return "Performers";
  if (category === "mascots") return "Merken met een mascotte";
  return "Makers van korte social video";
}

function speaks(preset: MotionActionPreset): boolean {
  if (SPEAKING.has(preset.id)) return true;
  const voice = preset.audioSuggestions.voiceSuggestion?.toLowerCase() ?? "";
  return /speak|interview|host|presenter|voice-over|voiceover/.test(voice);
}

function characters(preset: MotionActionPreset): number {
  let count = preset.requiredInputs.includes("person") ? 1 : 0;
  if (preset.optionalInputs.includes("reporter")) count += 1;
  if (/team|group|handshake|high_five/.test(preset.id)) count = Math.max(count, 2);
  return count;
}

export function productionInputForMotionPreset(preset: MotionActionPreset): ProductionQuoteInput {
  const context = buildPresetProductionContext({
    sourceType: "MOTION_PRESET",
    sourceId: preset.id,
  });
  const scenes = Math.max(1, context.scenePlan.length);
  const duration = context.scenePlan.reduce((sum, scene) => sum + (scene.durationSeconds ?? 4), 0);
  const talking = speaks(preset);
  return {
    id: preset.id,
    name: preset.title,
    category: preset.category,
    audience: audience(preset.category),
    uploads: preset.requiredInputs.length,
    generatedImages: scenes,
    reusedImages: 0,
    scenes,
    durationSeconds: duration || preset.recommendedDurationSeconds,
    animationScenes: scenes,
    lipsyncShots: talking ? Math.max(1, characters(preset)) : 0,
    voiceCharacters: talking ? 80 : 0,
    music: "library",
    sfx: preset.sfxSuggestions.length > 0,
    subscription: "none",
  };
}

export function productionInputForBusinessCard(id: string, title: string): ProductionQuoteInput {
  if (id === "business-series-guest") {
    return {
      id,
      name: title,
      category: "business",
      audience: "Ondernemers, nog niet publiek",
      uploads: 2,
      generatedImages: 0,
      reusedImages: 0,
      scenes: 0,
      durationSeconds: 0,
      animationScenes: 0,
      lipsyncShots: 0,
      voiceCharacters: 0,
      music: "none",
      sfx: false,
      subscription: "studio",
    };
  }
  return {
    id,
    name: title,
    category: "business",
    audience: "Lokale ondernemers",
    uploads: 2,
    generatedImages: 0,
    reusedImages: 2,
    scenes: 1,
    durationSeconds: 15,
    animationScenes: 0,
    lipsyncShots: 0,
    voiceCharacters: 0,
    music: "library",
    sfx: false,
    subscription: "creator",
  };
}

export function quoteAllPresets(): PricedQuote[] {
  const motionIds = new Set<string>();
  const rows = getAllMotionActionPresets().map((preset) => {
    motionIds.add(preset.id);
    return quoteProduction(productionInputForMotionPreset(preset));
  });
  for (const card of studioPresetCards()) {
    if (motionIds.has(card.id)) continue;
    rows.push(quoteProduction(productionInputForBusinessCard(card.id, card.title)));
  }
  return rows;
}

export function subscriptionYields() {
  return (["creator", "pro", "studio"] as const).map((plan) => {
    const catalog = STUDIO_NL_TARGET_CATALOG[plan];
    const exVat = catalog.grossConsumerPriceEur / (1 + NL_VAT_RATE);
    return {
      plan,
      grossEur: catalog.grossConsumerPriceEur,
      publishedMonthlyHc: catalog.monthlyHcGrant,
      storageGb: OFFICIAL_PLAN_STORAGE_GB[plan],
      exVatEurPerHcAtFullUse: exVatEurPerHc(catalog.grossConsumerPriceEur, catalog.monthlyHcGrant),
      revenueExVatAtUse: {
        25: exVat,
        50: exVat,
        75: exVat,
        100: exVat,
      },
    };
  });
}
