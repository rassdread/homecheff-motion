/**
 * Customer music scenarios on the existing HC structure.
 * Prices stay inactive. Three variants are never budgeted as one generation.
 */

import { quoteLockedMusicCharge } from "@/lib/elevenlabs-audio-pricing";
import { technicalHcFromProviderUsd } from "@/lib/studio-2-customer-prices";
import { estimatedMusicUsd } from "@/lib/studio-fase511-music-quote";
import { worstGrossEurPerHc } from "@/lib/elevenlabs-audio-pricing";

export type MusicScenarioId = "A" | "B" | "C" | "D" | "E" | "F" | "G";

export type MusicScenarioQuote = {
  id: MusicScenarioId;
  labelNl: string;
  providerUsd: number;
  internalUsd: number;
  withRepairReserveUsd: number;
  technicalHc: number;
  effectiveEur: number;
  pricesActivated: false;
  uncertainty: string;
};

const BASE_VIDEO_USD = 2.038;
const REPAIR_RESERVE = 0.2;

function quote(id: MusicScenarioId, labelNl: string, musicUsd: number, uncertainty: string): MusicScenarioQuote {
  const providerUsd = Math.round((BASE_VIDEO_USD + musicUsd) * 10000) / 10000;
  const withRepairReserveUsd = Math.round((providerUsd + REPAIR_RESERVE) * 10000) / 10000;
  const technicalHc = technicalHcFromProviderUsd(withRepairReserveUsd);
  return {
    id,
    labelNl,
    providerUsd,
    internalUsd: providerUsd,
    withRepairReserveUsd,
    technicalHc,
    effectiveEur: Math.round(technicalHc * worstGrossEurPerHc() * 100) / 100,
    pricesActivated: false,
    uncertainty,
  };
}

export function fase511MusicScenarios(): MusicScenarioQuote[] {
  const one = estimatedMusicUsd(42, 1);
  const three = estimatedMusicUsd(42, 3);
  return [
    quote("A", "Video met bestaande muziek", 0, "Hergebruik alleen na expliciete keuze en passende rechten."),
    quote("B", "Video met één nieuw gegenereerd muzieknummer", one, "Actuele ElevenLabs-prijs $0.15 per minuut; abonnement blijft UNVERIFIED."),
    quote("C", "Video met drie nieuwe muziekvarianten", three, "Drie generaties, niet één. Budgetplafond $0.50 is nog niet vrijgegeven."),
    quote("D", "Vervolgaflevering met hergebruik van bestaande muziek", 0, "Alleen als de klant dezelfde muziek bewust houdt."),
    quote("E", "Na eerste beoordeling alleen de muziek aanpassen", one, "Volume, ducking en fade blijven lokaal en gratis. Een nieuwe compositie is een nieuwe generatie."),
    quote("F", "Video met eigen geüploade muziek", 0, "Klant blijft verantwoordelijk voor de rechten van de upload."),
    quote("G", "Video met uitsluitend een TikTok-muziekkeuze", 0, "TikTok-audio mag niet in een downloadbare standalone-MP4."),
  ];
}

export function lockedMusicCatalogStillCoversOneGeneration(): boolean {
  return quoteLockedMusicCharge({ durationSeconds: 42, variants: 1 }).chargeHc != null;
}

export function v11TechnicalPriceHcRecheck(cogsUsd = 4.2109): number {
  return technicalHcFromProviderUsd(cogsUsd);
}
