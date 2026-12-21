/**
 * Phase A/B/C budgets and margin simulations.
 * Catalog prices stay inactive.
 */

import { worstGrossEurPerHc } from "@/lib/elevenlabs-audio-pricing";
import { PRICING_EUR_TO_USD } from "@/lib/studio-production-pricing-observed";
import { brandingDiscountImpact, BRANDING_DISCOUNT_ACTIVATED } from "@/lib/studio-2-customer-prices";
import { q3Turbo1080Quote, viduLipsyncQuote, VIDU_CREDIT_USD } from "@/lib/studio-2-vidu-quote";
import { estimateElevenLabsTtsCostUsd, OPENAI_DALLE3_IMAGE_USD, OPENAI_VISION_BASE_USD } from "@/lib/studio-cost-estimates";
import { episode3Storyboard, EPISODE_3_RASTA_LINE_1, EPISODE_3_SERGIO_LINE, EPISODE_3_TWENTY_LINE } from "@/lib/studio-episode-3-kerstballen";
import { localQcProductionCost, NOTIFICATION_USD_PER_MESSAGE, ORCHESTRATION_USD_PER_STEP, PRODUCTION_INFRA_USD_PER_MINUTE } from "@/lib/studio-live-cost-ledger";
import { episode3RevisedBudget } from "@/lib/studio-live-episode3-budget";

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function clampSeconds(value: number): number {
  return Math.min(16, Math.max(1, Math.round(value)));
}

export function technicalHcAtMargin(cogsUsd: number, margin: number): number {
  if (!(cogsUsd > 0)) return 0;
  const revenueUsdPerHc = worstGrossEurPerHc() * PRICING_EUR_TO_USD;
  const targetRevenueUsd = cogsUsd / (1 - margin);
  return Math.max(1, Math.ceil(targetRevenueUsd / revenueUsdPerHc));
}

export function episode3PhaseBudgets() {
  const board = episode3Storyboard();
  const revised = episode3RevisedBudget();
  const plates = board.scenes.length;
  const plateUsd = plates * OPENAI_DALLE3_IMAGE_USD;
  const newSpeechLines = [EPISODE_3_RASTA_LINE_1, EPISODE_3_TWENTY_LINE, EPISODE_3_SERGIO_LINE];
  const speechUsd = newSpeechLines.reduce((sum, line) => sum + estimateElevenLabsTtsCostUsd({ characterCount: line.length, modelId: "eleven_multilingual_v2" }), 0);
  const reusedSpeechUsd = 0;
  const qcImages = plates;
  const localQc = localQcProductionCost(qcImages);
  const paidVisionBudgetUsd = round4(qcImages * OPENAI_VISION_BASE_USD);
  const audioUsd = 0.12;
  const previewInfraUsd = round4(PRODUCTION_INFRA_USD_PER_MINUTE * 2 + ORCHESTRATION_USD_PER_STEP * plates + NOTIFICATION_USD_PER_MESSAGE);
  const phaseAEstimated = round4(plateUsd + speechUsd + reusedSpeechUsd + audioUsd + localQc.usd + previewInfraUsd);
  const phaseAMaximum = round4(phaseAEstimated + plates * OPENAI_DALLE3_IMAGE_USD * 0.5 + paidVisionBudgetUsd);

  let motionCredits = 0;
  let lipsyncCredits = 0;
  for (const scene of board.scenes) {
    const seconds = clampSeconds(scene.end - scene.start);
    motionCredits += q3Turbo1080Quote(seconds).credits;
    const speech = Boolean(scene.dialogue);
    const speaker = scene.dialogue?.includes(":") ? scene.dialogue.slice(0, scene.dialogue.indexOf(":")).trim() : null;
    const lipsync = Boolean(speech && speaker && speaker !== "Emma" && scene.characters.includes(speaker));
    if (lipsync) lipsyncCredits += viduLipsyncQuote(seconds).credits;
  }
  const viduCredits = motionCredits + lipsyncCredits;
  const viduUsd = round4(viduCredits * VIDU_CREDIT_USD);
  const finalQc = localQcProductionCost(plates * 2);
  const phaseBEstimated = round4(viduUsd + finalQc.usd + PRODUCTION_INFRA_USD_PER_MINUTE * 3);
  const phaseBMaximum = round4(phaseBEstimated + viduUsd * 0.15);

  const phaseCReserve = round4(Math.max(revised.repairReserveUsd, phaseAMaximum + viduUsd * 0.2));
  const technical30s = 2.77;
  const repairRound = revised.totalUsd;

  return {
    plates,
    newSpeechRecordings: 3,
    phaseA: {
      plateUsd: round4(plateUsd),
      speechUsd: round4(speechUsd),
      audioUsd,
      localQcUsd: localQc.usd,
      paidVisionBudgetUsd,
      infraUsd: previewInfraUsd,
      estimatedUsd: phaseAEstimated,
      maximumUsd: phaseAMaximum,
    },
    phaseB: {
      viduCredits,
      viduUsd,
      motionCredits,
      lipsyncCredits,
      finalQcUsd: finalQc.usd,
      estimatedUsd: phaseBEstimated,
      maximumUsd: phaseBMaximum,
    },
    phaseC: {
      repairReserveUsd: phaseCReserve,
      maximumUsd: phaseCReserve,
    },
    difference: {
      technicalThirtySecondUsd: technical30s,
      technicalThirtySecondHcAt65: technicalHcAtMargin(technical30s, 0.65),
      repairRoundUsd: repairRound,
      explanation: "431 HC hoort bij de technische raming van $2,77 voor een normale 30s-productie tegen 65% marge. De herstelronde van circa $4,13 telt nieuwe platen, drie nieuwe stemmen, beweging, lipsync, controle en herstelreserve. Dat is een andere opdracht dan de kale technische 30s-kost.",
    },
    revisedViduCredits: revised.revisedViduCredits,
    paidVisionStarted: false,
    pricesActivated: false,
    brandingDiscountActivated: BRANDING_DISCOUNT_ACTIVATED,
  };
}

export function productionPriceScenarios() {
  const phase = episode3PhaseBudgets();
  const normal = 2.77 + localQcProductionCost(8).usd + 0.04;
  const firstEpisode = phase.phaseA.estimatedUsd + phase.phaseB.estimatedUsd + phase.phaseC.repairReserveUsd * 0.25;
  const sequel = firstEpisode - phase.phaseA.plateUsd * 0.35 - 0.04;
  const repair = phase.difference.repairRoundUsd;
  const development = 0;
  const kinds = {
    normalNewProduction: round4(normal),
    firstSeriesEpisode: round4(firstEpisode),
    sequelWithReuse: round4(sequel),
    internalRepairRound: round4(repair),
    developmentAndResearch: development,
  };
  const margins = [0.5, 0.55, 0.6, 0.65] as const;
  const repairRates = [0, 0.1, 0.2, 0.35];
  return {
    kinds,
    repairRates: repairRates.map((rate) => ({
      rate,
      sequelUsd: round4(kinds.sequelWithReuse * (1 + rate)),
    })),
    prices: margins.map((margin) => {
      const hc = technicalHcAtMargin(kinds.sequelWithReuse, margin);
      return {
        margin,
        hc,
        branded: brandingDiscountImpact(hc),
      };
    }),
    pricesActivated: false,
  };
}
