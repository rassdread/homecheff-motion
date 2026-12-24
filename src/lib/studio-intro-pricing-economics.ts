/**
 * Prepared 5.67C economics snapshot.
 * Reuses the central HomeCheff HC face and Growth affiliate formulas.
 * Does not mint HC, pay affiliates, or change live prices.
 */

export const HC_FACE_EUR = 0.01;
export const HC_FACE_CENTS_PER_HC = 1;
export const INTRO_VAT_RATE = 0.21;
export const INTRO_MARGIN_STRIPE_PCT = 0.015;
export const INTRO_AFFILIATE_STRIPE_PCT = 0.014;
export const INTRO_STRIPE_FIXED_EUR = 0.25;
export const INTRO_FX_USD_EUR = 0.9366;
export const INTRO_STORAGE_USD_PER_GB = 0.15;
export const INTRO_1080P_COGS_USD = 0.325;
export const INTRO_720P_COGS_USD = 0.3;
export const AFFILIATE_SHARE = 0.5;
export const MODEL_A_MIN_SELLER_FEE_BPS = 500;
export const MAIN10_SUB40 = { direct: 0.5, partner: 0.4, main: 0.1 } as const;

export const INTRO_PACKS = [
  { id: "pack_500", priceEur: 4.99, hcGrant: 250 },
  { id: "pack_1250", priceEur: 9.99, hcGrant: 500 },
  { id: "pack_3000", priceEur: 19.99, hcGrant: 1000 },
  { id: "pack_8000", priceEur: 49.99, hcGrant: 2500 },
] as const;

export const INTRO_PLANS = {
  creator: { monthlyEur: 15, yearlyEur: 150, monthlyHc: 900, discount: 0.1, storageGb: 5 },
  pro: { monthlyEur: 29, yearlyEur: 290, monthlyHc: 1800, discount: 0.15, storageGb: 25 },
  studio: { monthlyEur: 79, yearlyEur: 790, monthlyHc: 5000, discount: 0.2, storageGb: 100 },
} as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function hcFaceValueEur(hcGranted: number): number {
  return round2(Math.max(0, Math.floor(hcGranted)) / 100);
}

export function customerPackEur(hc: number, packEurPerHc = 19.99 / 1000): number {
  return round2(hc * packEurPerHc);
}

export function netExVatFromGrossInclusive(grossEur: number): number {
  return round2(grossEur / (1 + INTRO_VAT_RATE));
}

export function vatFromGrossInclusive(grossEur: number): number {
  return round2(grossEur - netExVatFromGrossInclusive(grossEur));
}

export function estimateAffiliateStripeFeeEur(grossEur: number): number {
  return round2(grossEur * INTRO_AFFILIATE_STRIPE_PCT + INTRO_STRIPE_FIXED_EUR);
}

/** Model A max seller exposure at the 500 bps premium-seller floor. */
export function modelAMaxSellerExposureEur(hcGranted: number): number {
  const orderCents = Math.max(0, Math.floor(hcGranted));
  const platformFeeCents = Math.round((orderCents * MODEL_A_MIN_SELLER_FEE_BPS) / 10_000);
  return Math.max(0, orderCents - platformFeeCents) / 100;
}

export type HcPlatformSplit = {
  grossPriceEur: number;
  vatEur: number;
  netReceiptEur: number;
  stripeFeeEur: number;
  hcGranted: number;
  hcFaceValueEur: number;
  platformFeeGrossEur: number;
  modelAMaxSellerExposureEur: number;
  eligiblePlatformRevenueEur: number;
  affiliate50PercentShareEur: number;
  remainingHomecheffContributionEur: number;
};

/**
 * Snapshot of Growth `allocateStudioHcBackedPlatformRevenue`.
 * Eligible = net ex VAT − Stripe 1.4%+€0.25 − Model A exposure.
 * Affiliate = 50% of eligible, never of HC face or VAT.
 */
export function allocateIntroHcBackedPlatformRevenue(input: {
  grossPriceEur: number;
  hcGranted: number;
}): HcPlatformSplit {
  const grossPriceEur = input.grossPriceEur;
  const netReceiptEur = netExVatFromGrossInclusive(grossPriceEur);
  const vatEur = vatFromGrossInclusive(grossPriceEur);
  const stripeFeeEur = estimateAffiliateStripeFeeEur(grossPriceEur);
  const hcGranted = Math.max(0, Math.floor(input.hcGranted));
  const faceEur = hcFaceValueEur(hcGranted);
  const sellerExposureEur = modelAMaxSellerExposureEur(hcGranted);
  const eligiblePlatformRevenueEur = round2(
    Math.max(0, netReceiptEur - stripeFeeEur - sellerExposureEur),
  );
  const affiliate50PercentShareEur = round2(eligiblePlatformRevenueEur * AFFILIATE_SHARE);
  return {
    grossPriceEur,
    vatEur,
    netReceiptEur,
    stripeFeeEur,
    hcGranted,
    hcFaceValueEur: faceEur,
    platformFeeGrossEur: round2(grossPriceEur - faceEur),
    modelAMaxSellerExposureEur: sellerExposureEur,
    eligiblePlatformRevenueEur,
    affiliate50PercentShareEur,
    remainingHomecheffContributionEur: round2(eligiblePlatformRevenueEur - affiliate50PercentShareEur),
  };
}

export function splitMainPartnerAffiliate(eligiblePlatformRevenueEur: number, hasParent: boolean) {
  const eligible = round2(Math.max(0, eligiblePlatformRevenueEur));
  if (!hasParent) {
    return {
      directEur: round2(eligible * MAIN10_SUB40.direct),
      partnerEur: 0,
      mainEur: 0,
      poolEur: round2(eligible * MAIN10_SUB40.direct),
    };
  }
  return {
    directEur: 0,
    partnerEur: round2(eligible * MAIN10_SUB40.partner),
    mainEur: round2(eligible * MAIN10_SUB40.main),
    poolEur: round2(eligible * MAIN10_SUB40.direct),
  };
}

/**
 * Corrected annual affiliate basis: yearly cash + twelve monthly HC grants.
 * The annual invoice still grants 0 HC upfront. Monthly lots do not write a second commission.
 */
export function correctedAnnualAffiliateHcGrant(monthlyHc: number): number {
  return monthlyHc * 12;
}

/** Previous bug retained only as a regression fixture. */
export function legacyBrokenAnnualAffiliateHcGrant(monthlyHc: number): number {
  return monthlyHc;
}

export function contributionMargin(input: {
  grossEur: number;
  months: number;
  hcGrant: number;
  discount: number;
  hcPerClip: number;
  cogsUsd: number;
  storageGb: number;
  affiliateEur?: number;
  chatUsd?: number;
  fx?: number;
  providerMult?: number;
}): { netEur: number; marginPercent: number; clips: number } {
  const fx = input.fx ?? INTRO_FX_USD_EUR;
  const stripe = input.grossEur * INTRO_MARGIN_STRIPE_PCT + INTRO_STRIPE_FIXED_EUR;
  const netEur = (input.grossEur - stripe) / (1 + INTRO_VAT_RATE);
  const clips = input.hcGrant / (input.hcPerClip * (1 - input.discount));
  const cogs = clips * input.cogsUsd * (input.providerMult ?? 1) * fx;
  const storage = input.storageGb * INTRO_STORAGE_USD_PER_GB * fx * input.months;
  const chat = (input.chatUsd ?? 0) * fx;
  const contrib = netEur - cogs - storage - chat - (input.affiliateEur ?? 0);
  return {
    netEur,
    clips,
    marginPercent: netEur > 0 ? (contrib / netEur) * 100 : 0,
  };
}
