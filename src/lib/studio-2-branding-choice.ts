/**
 * Customer choice between a Studio-branded export and a clean export.
 * The existing promo terms stay inactive until a definitive discount is recorded.
 * Internal clean sources remain stored. A branded purchase does not unlock the clean download.
 */

import { quoteStudioPromo, removeCreditLater, type PromoQuote } from "@/lib/studio-2-promo-discount";
import { studioPromoTerms } from "@/lib/studio-2-reuse";
import { STUDIO_CREDIT_TEXT } from "@/lib/studio-credit-badge";

export type BrandingLayerKind =
  | "studio-credit"
  | "customer-logo"
  | "product-maker"
  | "subtitle"
  | "commercial-cta"
  | "end-card";

export type BrandingChoice = {
  projectId: string;
  versionId: string | null;
  studioCredit: boolean;
  discountHcEnjoyed: number;
  brandingUpgraded: boolean;
};

export type BrandingQuote = {
  studioCredit: boolean;
  discountActive: boolean;
  discountPercent: number;
  originalHc: number | null;
  discountHc: number;
  finalHc: number | null;
  creditText: typeof STUDIO_CREDIT_TEXT;
  exampleVisibleInExport: true;
  proposalPercent: number | null;
};

export const BRAND_LAYERS: BrandingLayerKind[] = [
  "studio-credit",
  "customer-logo",
  "product-maker",
  "subtitle",
  "commercial-cta",
  "end-card",
];

/** Highest prepared step that is still only a proposal while the promo stays inactive. */
export const BRANDING_DISCOUNT_PROPOSAL_PERCENT = 10;

export function commercialDiscountPercent(): number {
  const terms = studioPromoTerms();
  return terms.active ? terms.discountPercent : 0;
}

export function quoteBrandingChoice(input: {
  originalHc: number | null;
  studioCredit: boolean;
  providerHc?: number | null;
}): BrandingQuote {
  const percent = input.studioCredit ? commercialDiscountPercent() : 0;
  const original = input.originalHc;
  const quoted: PromoQuote | null = original == null
    ? null
    : quoteStudioPromo({ originalHc: original, percent, providerHc: input.providerHc ?? null });
  return {
    studioCredit: input.studioCredit,
    discountActive: studioPromoTerms().active,
    discountPercent: percent,
    originalHc: original,
    discountHc: quoted?.discountHc ?? 0,
    finalHc: quoted?.finalHc ?? original,
    creditText: STUDIO_CREDIT_TEXT,
    exampleVisibleInExport: true,
    proposalPercent: studioPromoTerms().active ? null : BRANDING_DISCOUNT_PROPOSAL_PERCENT,
  };
}

export function persistBrandingChoice(input: BrandingChoice): BrandingChoice {
  return {
    projectId: input.projectId,
    versionId: input.versionId,
    studioCredit: input.studioCredit,
    discountHcEnjoyed: Math.max(0, input.discountHcEnjoyed),
    brandingUpgraded: input.brandingUpgraded,
  };
}

export function customerMayDownloadClean(choice: Pick<BrandingChoice, "studioCredit" | "brandingUpgraded">): boolean {
  return !choice.studioCredit || choice.brandingUpgraded;
}

export function customerMayDownloadBranded(choice: Pick<BrandingChoice, "studioCredit" | "brandingUpgraded">): boolean {
  return choice.studioCredit && !choice.brandingUpgraded;
}

export function downloadPathForChoice(choice: Pick<BrandingChoice, "studioCredit" | "brandingUpgraded">): "clean" | "credit" {
  return customerMayDownloadClean(choice) && (!choice.studioCredit || choice.brandingUpgraded) ? "clean" : "credit";
}

export function brandingUpgradeCharge(choice: Pick<BrandingChoice, "studioCredit" | "discountHcEnjoyed" | "brandingUpgraded">): {
  allowed: boolean;
  chargeHc: number;
  regenerate: false;
} {
  if (!choice.studioCredit || choice.brandingUpgraded) {
    return { allowed: false, chargeHc: 0, regenerate: false };
  }
  return { allowed: true, chargeHc: removeCreditLater({ discountHcEnjoyed: choice.discountHcEnjoyed }).chargeHc, regenerate: false };
}

export function applyBrandingUpgrade(choice: BrandingChoice): BrandingChoice {
  const upgrade = brandingUpgradeCharge(choice);
  if (!upgrade.allowed) return choice;
  return { ...choice, studioCredit: false, brandingUpgraded: true };
}

export function visibleLayers(input: {
  studioCredit: boolean;
  customerLogo: boolean;
  productMaker: boolean;
  subtitle: boolean;
  commercialCta: boolean;
  endCard: boolean;
}): Record<BrandingLayerKind, boolean> {
  return {
    "studio-credit": input.studioCredit,
    "customer-logo": input.customerLogo,
    "product-maker": input.productMaker,
    subtitle: input.subtitle,
    "commercial-cta": input.commercialCta,
    "end-card": input.endCard,
  };
}

export function readStoredBrandingChoice(snapshot: unknown, projectId: string, versionId: string | null): BrandingChoice {
  const row = snapshot && typeof snapshot === "object" ? snapshot as Record<string, unknown> : {};
  return persistBrandingChoice({
    projectId,
    versionId,
    studioCredit: row.studioCredit === true,
    discountHcEnjoyed: typeof row.discountHcEnjoyed === "number" ? row.discountHcEnjoyed : 0,
    brandingUpgraded: row.brandingUpgraded === true,
  });
}
