/**
 * Price simulations from existing technical quotes.
 * Catalog checkout stays pending. The 65% target margin is unchanged.
 */

import { quoteMotion1080p, quoteViduLipsync, brandingDiscountImpact, BRANDING_DISCOUNT_ACTIVATED } from "@/lib/studio-2-customer-prices";
import { TARGET_GROSS_MARGIN } from "@/lib/studio-production-pricing-observed";
import { expectedProductionCogs } from "@/lib/studio-live-cost-model";

const PLATE_USD = 0.04;
const SPEECH_USD = 0.03;
const QC_USD = 0.02;
const RENDER_USD = 0.01;

export function simulateLiveProduction(input: {
  seconds: number;
  shots: number;
  spokenShots: number;
  lipsyncShots: number;
  reuseMotion?: boolean;
  reuseSpeech?: boolean;
  montageOnly?: boolean;
}) {
  const shotSeconds = Math.min(16, Math.max(1, Math.round(input.seconds / Math.max(1, input.shots))));
  const motionQuote = input.reuseMotion || input.montageOnly ? { providerUsd: 0, technicalHc: 0 } : quoteMotion1080p(shotSeconds);
  const lipsyncQuote = input.montageOnly || input.lipsyncShots === 0 ? { providerUsd: 0, technicalHc: 0 } : quoteViduLipsync(shotSeconds);
  const motion = { providerUsd: motionQuote.providerUsd * (input.reuseMotion || input.montageOnly ? 0 : input.shots), technicalHc: motionQuote.technicalHc * (input.reuseMotion || input.montageOnly ? 0 : input.shots) };
  const lipsync = { providerUsd: lipsyncQuote.providerUsd * (input.montageOnly ? 0 : input.lipsyncShots), technicalHc: lipsyncQuote.technicalHc * (input.montageOnly ? 0 : input.lipsyncShots) };
  const plates = input.montageOnly || input.reuseMotion ? 0 : input.shots * PLATE_USD;
  const speech = input.reuseSpeech || input.montageOnly ? 0 : input.spokenShots * SPEECH_USD;
  const cogs = expectedProductionCogs({
    newProviderUsd: motion.providerUsd + lipsync.providerUsd + plates + speech,
    expectedRepairUsd: null,
    qcUsd: QC_USD,
    renderUsd: RENDER_USD,
    reuseSavingsUsd: 0,
  });
  const hc = motion.technicalHc + lipsync.technicalHc;
  const branded = brandingDiscountImpact(hc);
  return {
    seconds: input.seconds,
    cogsUsd: Math.round(cogs * 10000) / 10000,
    technicalHc: hc,
    catalogCheckout: "pending_catalog" as const,
    targetGrossMargin: TARGET_GROSS_MARGIN,
    brandingDiscountActivated: BRANDING_DISCOUNT_ACTIVATED,
    brandedTechnicalHc: branded.finalHc,
    repairAverage: "insufficient_history" as const,
  };
}

export function standardPriceSimulations() {
  const durations = [5, 10, 15, 20, 30, 45, 60];
  return {
    durations: durations.map((seconds) => simulateLiveProduction({ seconds, shots: Math.max(1, Math.round(seconds / 5)), spokenShots: Math.max(1, Math.round(seconds / 6)), lipsyncShots: Math.max(1, Math.round(seconds / 8)) })),
    returningEpisode: simulateLiveProduction({ seconds: 30, shots: 8, spokenShots: 6, lipsyncShots: 5, reuseMotion: false }),
    existingMedia: simulateLiveProduction({ seconds: 30, shots: 8, spokenShots: 6, lipsyncShots: 5, reuseMotion: true, reuseSpeech: true }),
    montageOnly: simulateLiveProduction({ seconds: 30, shots: 8, spokenShots: 6, lipsyncShots: 0, montageOnly: true }),
    textOnly: simulateLiveProduction({ seconds: 30, shots: 8, spokenShots: 6, lipsyncShots: 0, montageOnly: true }),
    musicOnly: simulateLiveProduction({ seconds: 30, shots: 8, spokenShots: 6, lipsyncShots: 0, montageOnly: true }),
    voiceOnly: simulateLiveProduction({ seconds: 30, shots: 8, spokenShots: 1, lipsyncShots: 0, reuseMotion: true }),
  };
}
