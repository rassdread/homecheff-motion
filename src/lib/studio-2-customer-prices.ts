/**
 * Technical customer prices from provider cost and the existing 65% margin rule.
 * Checkout still uses the locked catalog. A missing catalog price stays unpriced
 * and cannot become a free customer production.
 */

import { worstGrossEurPerHc } from "@/lib/elevenlabs-audio-pricing";
import { PRICING_EUR_TO_USD, TARGET_GROSS_MARGIN } from "@/lib/studio-production-pricing-observed";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { activeActionHc } from "@/lib/studio-production-price-catalog";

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

function catalogBlocks5s(seconds: number): number {
  return Math.max(1, Math.ceil(Math.max(1, seconds) / 5));
}

export function quoteMotion1080p(seconds: number) {
  const provider = q3Turbo1080Quote(seconds);
  const hc = technicalHcFromProviderUsd(provider.usd);
  const revenueEur = round4(hc * worstGrossEurPerHc());
  const unit = activeActionHc("motion_render_5s_1080p_turbo");
  const catalogHc = unit == null ? null : catalogBlocks5s(seconds) * unit;
  return {
    seconds,
    providerUsd: provider.usd,
    providerEur: provider.eur,
    technicalHc: hc,
    catalogHc,
    customerEur: catalogHc == null ? revenueEur : catalogHc * 0.01,
    checkout: catalogHc == null ? "pending_catalog" as const : "catalog" as const,
    freeBecauseUnpriced: false,
  };
}

export function quoteViduLipsync(seconds: number) {
  const provider = viduLipsyncQuote(seconds);
  const hc = technicalHcFromProviderUsd(provider.usd);
  const unit = activeActionHc("lipsync_5s");
  const catalogHc = unit == null ? null : catalogBlocks5s(seconds) * unit;
  return {
    seconds,
    providerUsd: provider.usd,
    technicalHc: hc,
    catalogTalkingAvatarHc: activeActionHc("lipsync_talking_avatar") ?? STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar,
    catalogHc,
    checkout: catalogHc == null ? "pending_catalog" as const : "catalog" as const,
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
