/**
 * Technical customer prices from provider cost and the existing 65% margin rule.
 * Checkout still uses the locked catalog. A missing catalog price stays unpriced
 * and cannot become a free customer production.
 */

import { worstGrossEurPerHc } from "@/lib/elevenlabs-audio-pricing";
import { PRICING_EUR_TO_USD, TARGET_GROSS_MARGIN } from "@/lib/studio-production-pricing-observed";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

export const BRANDING_DISCOUNT_PERCENT = 10;
export const BRANDING_DISCOUNT_ACTIVATED = false;

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function technicalHcFromProviderUsd(cogsUsd: number): number {
  if (!(cogsUsd > 0)) return 0;
  const revenueUsdPerHc = worstGrossEurPerHc() * PRICING_EUR_TO_USD;
  const targetRevenueUsd = cogsUsd / (1 - TARGET_GROSS_MARGIN);
  return Math.max(1, Math.ceil(targetRevenueUsd / revenueUsdPerHc));
}

export function quoteMotion1080p(seconds: number) {
  const provider = q3Turbo1080Quote(seconds);
  const hc = technicalHcFromProviderUsd(provider.usd);
  const revenueEur = round4(hc * worstGrossEurPerHc());
  return {
    seconds,
    providerUsd: provider.usd,
    providerEur: provider.eur,
    technicalHc: hc,
    catalogHc: null as number | null,
    customerEur: revenueEur,
    checkout: "pending_catalog" as const,
    freeBecauseUnpriced: false,
  };
}

export function quoteViduLipsync(seconds: number) {
  const provider = viduLipsyncQuote(seconds);
  const hc = technicalHcFromProviderUsd(provider.usd);
  return {
    seconds,
    providerUsd: provider.usd,
    technicalHc: hc,
    catalogTalkingAvatarHc: STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar,
    catalogHc: null as number | null,
    checkout: "pending_catalog" as const,
    freeBecauseUnpriced: false,
  };
}

export function brandingDiscountImpact(originalHc: number) {
  const percent = BRANDING_DISCOUNT_PERCENT;
  const discountHc = Math.round(originalHc * percent / 100);
  const finalHc = originalHc - discountHc;
  return {
    activated: BRANDING_DISCOUNT_ACTIVATED,
    percent,
    originalHc,
    discountHc,
    finalHc,
    configurable: true,
  };
}

export function customerPriceOverview() {
  const motion5 = quoteMotion1080p(5);
  const lipsync5 = quoteViduLipsync(5);
  return {
    targetGrossMargin: TARGET_GROSS_MARGIN,
    worstGrossEurPerHc: worstGrossEurPerHc(),
    motion1080p5s: motion5,
    viduLipsync5s: lipsync5,
    branding: brandingDiscountImpact(motion5.technicalHc),
    unconfirmed: ["thinking", "storage", "payment fees", "music rights"],
  };
}
