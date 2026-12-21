/**
 * Cost split for live Studio productions.
 * Unknown amounts stay unknown. They are never booked as zero.
 */

import { worstGrossEurPerHc } from "@/lib/elevenlabs-audio-pricing";
import { PRICING_EUR_TO_USD } from "@/lib/studio-production-pricing-observed";
import { brandingDiscountImpact } from "@/lib/studio-2-customer-prices";
import { technicalHcAtMargin } from "@/lib/studio-live-phase-budget";

export type CostCertainty = "measured" | "verified" | "estimated" | "unknown";

export type CostBucket = {
  id: string;
  label: string;
  usd: number | null;
  certainty: CostCertainty;
  recurring: boolean;
};

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function knownUsd(buckets: CostBucket[]): { usd: number; unknown: number } {
  let usd = 0;
  let unknown = 0;
  for (const bucket of buckets) {
    if (bucket.usd == null || bucket.certainty === "unknown") unknown += 1;
    else usd += bucket.usd;
  }
  return { usd: round4(usd), unknown };
}

export function customerPriceFromCogs(cogsUsd: number, margin: number) {
  const hc = technicalHcAtMargin(cogsUsd, margin);
  const branded = brandingDiscountImpact(hc);
  const revenueUsd = hc * worstGrossEurPerHc() * PRICING_EUR_TO_USD;
  const brandedRevenueUsd = branded.finalHc * worstGrossEurPerHc() * PRICING_EUR_TO_USD;
  return {
    margin,
    hc,
    brandedHc: branded.finalHc,
    remainingMargin: revenueUsd > 0 ? round4((revenueUsd - cogsUsd) / revenueUsd) : null,
    brandedRemainingMargin: brandedRevenueUsd > 0 ? round4((brandedRevenueUsd - cogsUsd) / brandedRevenueUsd) : null,
    vat: "unknown" as const,
    transactionFees: "unknown" as const,
    fx: PRICING_EUR_TO_USD,
    worstGrossEurPerHc: worstGrossEurPerHc(),
    pricesActivated: false,
  };
}

export function fase57dCostModel(input: {
  phaseAEstimatedUsd: number;
  plateUsd: number;
  speechUsd: number;
  musicUsd: number;
  localQcUsd: number;
  infraUsd: number;
  multimodalUsd: number;
  blindSetUsd: number;
  laterInspectUsd: number;
  phaseBUsd: number;
  repairReserveUsd: number;
}) {
  const development: CostBucket[] = [
    { id: "A", label: "Eenmalige ontwikkelkosten", usd: null, certainty: "unknown", recurring: false },
    { id: "B", label: "Onderzoek en benchmarktests", usd: round4(input.multimodalUsd + input.blindSetUsd + input.laterInspectUsd), certainty: "estimated", recurring: false },
    { id: "G", label: "Chat- en orchestratiekosten", usd: null, certainty: "unknown", recurring: false },
  ];
  const production: CostBucket[] = [
    { id: "C", label: "Normale productiekosten fase A platen, stem, muziek", usd: round4(input.plateUsd + input.speechUsd + input.musicUsd), certainty: "estimated", recurring: true },
    { id: "D", label: "Terugkerende lokale kwaliteitscontrole", usd: input.localQcUsd, certainty: "estimated", recurring: true },
    { id: "E", label: "Afgekeurde generaties", usd: null, certainty: "unknown", recurring: false },
    { id: "F", label: "Herstelkosten", usd: input.repairReserveUsd, certainty: "estimated", recurring: false },
    { id: "H", label: "Worker en infrastructuur", usd: input.infraUsd, certainty: "estimated", recurring: true },
    { id: "I", label: "Opslag en dataverkeer", usd: 0.001, certainty: "estimated", recurring: true },
    { id: "J", label: "Notificaties", usd: 0.0004, certainty: "estimated", recurring: true },
    { id: "K", label: "Hergebruikte assets", usd: 0, certainty: "verified", recurring: true },
  ];
  const firstEpisode = round4(input.phaseAEstimatedUsd + input.phaseBUsd + input.repairReserveUsd * 0.25);
  const sequel = round4(firstEpisode - input.plateUsd * 0.35 - 0.04);
  return {
    actualUsdEmptyReason: "Live productielogs schrijven estimatedUsd en laten actualUsd leeg, omdat de providerantwoorden geen gefactureerd bedrag teruggeven. Leeg blijft onbekend en wordt niet als nul geboekt.",
    development,
    production,
    blindSetExcludedFromRecurring: true,
    firstEpisodeUsd: firstEpisode,
    sequelUsd: sequel,
    newCharactersUsd: firstEpisode,
    reusedCharactersUsd: sequel,
    reusedVoiceUsd: round4(sequel - input.speechUsd),
    reusedLocationsUsd: sequel,
    reusedCommercialUsd: sequel,
    oneRejectedPlateUsd: round4(sequel + 0.04),
    oneRejectedMotionUsd: round4(sequel + 0.15),
    oneRejectedLipsyncUsd: round4(sequel + 0.08),
    repairRates: [0.1, 0.2, 0.35].map((rate) => ({ rate, usd: round4(sequel * (1 + rate)) })),
    prices: [0.5, 0.55, 0.6, 0.65].map((margin) => customerPriceFromCogs(sequel, margin)),
    phaseAEstimatedUsd: input.phaseAEstimatedUsd,
  };
}
