/**
 * Cost labels for a customer production.
 * An unknown line stays unknown. It is not stored as zero.
 * These figures are estimates from the existing provider list, not a customer price.
 */

import { q3Turbo1080Quote, viduLipsyncQuote, USD_TO_EUR_2026_12_17 } from "@/lib/comedy-cinematic-budget";
import { estimateShortLampEpisode } from "@/lib/studio-2-lamp-episode";
import { STUDIO_NL_HC_ACTION_TARGETS, STUDIO_NL_TARGET_CATALOG } from "@/lib/studio-nl-b2c-catalog";
import { OFFICIAL_SUBSCRIPTION_MONTHLY_EUR } from "@/lib/studio-subscription-prices";
import { OFFICIAL_PLAN_STORAGE_GB } from "@/lib/studio-subscription-storage";
import { usdToCredits } from "@/lib/studio-credit-constants";
import { PROMO_DISCOUNT_STEPS, highestDiscountForContribution } from "@/lib/studio-2-promo-discount";
import { UNVERIFIED_PACK_ASSUMPTION, grossEurPerHc } from "@/lib/studio-financial-model";

export type CostStatus = "MEASURED" | "PROVIDER_REPORTED" | "CALCULATED" | "ESTIMATED" | "UNKNOWN";

export type CostLine = { id: string; usd: number | null; status: CostStatus };

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function lampProductionBudgets(): {
  normal: CostLine;
  recurring: CostLine;
  oneRepair: CostLine;
  twoRepairs: CostLine;
  proposedMaximumUsd: number;
  unknown: string[];
} {
  const base = estimateShortLampEpisode();
  const repair = round4(q3Turbo1080Quote(4).usd + viduLipsyncQuote(4).usd);
  return {
    normal: { id: "first-episode", usd: base.firstUsd, status: "ESTIMATED" },
    recurring: { id: "next-episode", usd: base.recurringUsd, status: "ESTIMATED" },
    oneRepair: { id: "one-motion-and-lipsync", usd: repair, status: "CALCULATED" },
    twoRepairs: { id: "two-motion-and-lipsync", usd: round4(repair * 2), status: "CALCULATED" },
    proposedMaximumUsd: round4(base.firstUsd + repair * 2),
    unknown: ["muziekrechten", "opslag", "worker", "dataverkeer"],
  };
}

export function subscriptionCapacity(): Array<{
  plan: string;
  targetEur: number;
  legacyEur: number;
  hc: number;
  storageGb: number;
  pricedMotion5s720: number;
  motion1080Priced: false;
  localEdits: "included";
}> {
  return (["creator", "pro", "studio"] as const).map((plan) => ({
    plan,
    targetEur: STUDIO_NL_TARGET_CATALOG[plan].grossConsumerPriceEur,
    legacyEur: OFFICIAL_SUBSCRIPTION_MONTHLY_EUR[plan],
    hc: STUDIO_NL_TARGET_CATALOG[plan].monthlyHcGrant,
    storageGb: OFFICIAL_PLAN_STORAGE_GB[plan],
    pricedMotion5s720: Math.floor(STUDIO_NL_TARGET_CATALOG[plan].monthlyHcGrant / STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo),
    motion1080Priced: false,
    localEdits: "included",
  }));
}

/** Recorded comedy spend. Used for internal estimates, not a new customer price. */
export const COMEDY_LEDGER = {
  source: "phase4f9/spend.json",
  chargedUsd: 9.8933,
  unusedUsd: 2.3524,
  failedUsd: 0,
  keptUsd: 7.5409,
  imagesUsd: 2.5802,
  motionUsd: 3.965,
  lipsyncUsd: 0.9,
  audioUsd: 0.0957,
  localFinishUsd: 0,
} as const;

const LIST_MULTIPLE = 2.5;

export type CostScenario = {
  id: string;
  providerUsd: number;
  known: boolean;
  note: string;
};

export function comedyCostScenarios(): CostScenario[] {
  const kept = COMEDY_LEDGER.keptUsd;
  const repair = 0.9;
  return [
    { id: "first_time_kept", providerUsd: kept, known: true, note: "Wat het bestand niet als ongebruikt of mislukt markeert." },
    { id: "one_limited_repair", providerUsd: round4(kept + 0.2), known: false, note: "Eén extra lipsync of plaat. Het bedrag is een schatting, geen nieuwe bestelling." },
    { id: "one_wide_repair", providerUsd: round4(kept + repair), known: false, note: "Eén extra beweging plus lipsync, op de Vidu-lijstprijs afgerond." },
    { id: "two_repairs", providerUsd: round4(kept + repair * 2), known: false, note: "Twee van die rondes. Schatting." },
    { id: "next_episode_same_cast", providerUsd: 1.6, known: false, note: "Bestaande personages. Nieuwe scènes. Geen offerte." },
    { id: "next_episode_same_place", providerUsd: 1.4, known: false, note: "Ook de tuin blijft. Schatting." },
    { id: "one_scene", providerUsd: 0.45, known: false, note: "Eén beweging en, als er gesproken wordt, één lipsync." },
    { id: "text_and_music", providerUsd: 0, known: true, note: "Tekst en een bestaande track zijn lokaal. Een nieuwe track is dat niet." },
    { id: "new_film_like_this", providerUsd: COMEDY_LEDGER.chargedUsd, known: true, note: "Het hele geboekte bedrag, inclusief wat later niet in de film kwam." },
  ];
}

export function recommendFromProviderUsd(providerUsd: number): {
  priceChanged: false;
  hc: number;
  eur: number;
  contributionAtList: number;
} {
  const hc = usdToCredits(providerUsd);
  const eur = round4(providerUsd * LIST_MULTIPLE * USD_TO_EUR_2026_12_17);
  return { priceChanged: false, hc, eur, contributionAtList: 1 - 1 / LIST_MULTIPLE };
}

export function providerUsdToCentralHc(providerUsd: number): { hc: number; eur: number } {
  const eur = round4(providerUsd * LIST_MULTIPLE * USD_TO_EUR_2026_12_17);
  const hc = Math.round(eur / grossEurPerHc(UNVERIFIED_PACK_ASSUMPTION));
  return { hc, eur };
}

export function discountTable(providerUsd: number): Array<{ percent: number; contribution: number }> {
  const list = providerUsd * LIST_MULTIPLE;
  return PROMO_DISCOUNT_STEPS.map((percent) => {
    const price = list * (1 - percent / 100);
    return { percent, contribution: round4(1 - providerUsd / price) };
  });
}

export function responsibleDiscounts(): { at30: number | null; at40: number | null; at50: number | null } {
  return {
    at30: highestDiscountForContribution({ listMultiple: LIST_MULTIPLE, minimumContribution: 0.3 }),
    at40: highestDiscountForContribution({ listMultiple: LIST_MULTIPLE, minimumContribution: 0.4 }),
    at50: highestDiscountForContribution({ listMultiple: LIST_MULTIPLE, minimumContribution: 0.5 }),
  };
}
