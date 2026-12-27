/**
 * Single customer-facing source for Studio plans, HC and included work.
 * Customers see the central catalog entitlement. The Studio-local grant flag
 * stays off so this app never mints a second monthly HC lot.
 */

import { STUDIO_HC_PACK_CATALOG } from "@/lib/studio-hc-pack-catalog";
import { STUDIO_NL_TARGET_CATALOG, type StudioNlTargetPlanKey } from "@/lib/studio-nl-b2c-catalog";
import { OFFICIAL_PLAN_STORAGE_GB } from "@/lib/studio-subscription-storage";
import { subscriptionYearlyPriceEur } from "@/lib/studio-subscription-prices";

export const STUDIO_SUBSCRIPTION_HC_GRANT_FLAG = "STUDIO_SUBSCRIPTION_HC_GRANT_ENABLED";

export type PlanFeatureAvailability =
  | "free"
  | "included"
  | "limited"
  | "hc"
  | "combination"
  | "unavailable";

export type StudioPlanEntitlementId = "free" | StudioNlTargetPlanKey;

export type StudioPlanEntitlement = {
  id: StudioPlanEntitlementId;
  monthlyPriceEur: number;
  yearlyPriceEur: number;
  catalogMonthlyHc: number;
  deliveredMonthlyHc: number;
  storageGb: number;
  creditDiscountPercent: number;
};

export function subscriptionHcGrantEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[STUDIO_SUBSCRIPTION_HC_GRANT_FLAG] === "1" || env[STUDIO_SUBSCRIPTION_HC_GRANT_FLAG] === "on";
}

/** Local Studio mint amount. Default off. Central Growth grants are a separate engine. */
export function deliveredMonthlyHc(plan: StudioPlanEntitlementId, env: NodeJS.ProcessEnv = process.env): number {
  if (plan === "free") return 0;
  return subscriptionHcGrantEnabled(env) ? STUDIO_NL_TARGET_CATALOG[plan].monthlyHcGrant : 0;
}

/** Customer-facing monthly HC. Follows the published central catalog, not the local mint flag. */
export function customerFacingIncludedMonthlyHc(plan: StudioPlanEntitlementId): number {
  if (plan === "free") return 0;
  return STUDIO_NL_TARGET_CATALOG[plan].monthlyHcGrant;
}

export function studioPlanEntitlements(env: NodeJS.ProcessEnv = process.env): StudioPlanEntitlement[] {
  const paid: StudioNlTargetPlanKey[] = ["creator", "pro", "studio"];
  const discounts = { creator: 10, pro: 15, studio: 20 } as const;
  return [
    {
      id: "free",
      monthlyPriceEur: 0,
      yearlyPriceEur: 0,
      catalogMonthlyHc: 0,
      deliveredMonthlyHc: 0,
      storageGb: OFFICIAL_PLAN_STORAGE_GB.free,
      creditDiscountPercent: 0,
    },
    ...paid.map((id) => ({
      id,
      monthlyPriceEur: STUDIO_NL_TARGET_CATALOG[id].grossConsumerPriceEur,
      yearlyPriceEur: subscriptionYearlyPriceEur(STUDIO_NL_TARGET_CATALOG[id].grossConsumerPriceEur),
      catalogMonthlyHc: STUDIO_NL_TARGET_CATALOG[id].monthlyHcGrant,
      deliveredMonthlyHc: deliveredMonthlyHc(id, env),
      storageGb: OFFICIAL_PLAN_STORAGE_GB[id],
      creditDiscountPercent: discounts[id],
    })),
  ];
}

export const STUDIO_INCLUDED_LOCAL_FEATURES: Array<{ id: string; nl: string; availability: PlanFeatureAvailability }> = [
  { id: "text-photo", nl: "Tekst op een bestaande foto", availability: "free" },
  { id: "text-video", nl: "Tekst op een bestaande video", availability: "free" },
  { id: "edit-text", nl: "Bestaande teksten, lettertype, positie en kleur wijzigen", availability: "free" },
  { id: "subtitles", nl: "Bestaande ondertiteling aanpassen of verplaatsen", availability: "free" },
  { id: "music-volume", nl: "Bestaande muziek zachter of harder zetten", availability: "free" },
  { id: "own-music", nl: "Toegestane eigen muziek of de gratis muziekbibliotheek", availability: "free" },
  { id: "local-edit", nl: "Lokale overgangen, volgorde, eindkaart, MP4-export en opnieuw downloaden", availability: "free" },
  { id: "basic-assistant", nl: "Basisassistent zonder betaalde AI-aanroep", availability: "free" },
];

export const STUDIO_PAID_AI_FEATURES: Array<{ id: string; nl: string; availability: PlanFeatureAvailability }> = [
  { id: "ai-image", nl: "Nieuwe AI-afbeeldingen", availability: "hc" },
  { id: "ai-animation", nl: "Nieuwe AI-animaties", availability: "hc" },
  { id: "voice", nl: "Nieuwe voice-over", availability: "hc" },
  { id: "music", nl: "Nieuwe AI-muziek", availability: "hc" },
  { id: "lipsync", nl: "Nieuwe lipsync", availability: "hc" },
  { id: "character", nl: "Nieuwe personages of AI-achtergronden", availability: "hc" },
  { id: "paid-chat", nl: "Intelligente AI-regisseur met maandbudget en productiegoedkeuring", availability: "unavailable" },
  { id: "storyboard", nl: "Storyboardgeneratie", availability: "hc" },
  { id: "image-edit", nl: "AI-beeldbewerking", availability: "hc" },
];

export function studioPaidAiFeatures(env: NodeJS.ProcessEnv = process.env): Array<{ id: string; nl: string; availability: PlanFeatureAvailability }> {
  const chatOpen = env.STUDIO_CUSTOMER_LLM === "1";
  return STUDIO_PAID_AI_FEATURES.map((item) => (
    item.id === "paid-chat"
      ? { ...item, availability: chatOpen ? "limited" : "unavailable" }
      : item
  ));
}

export function publicMonthlyHcCopy(plan: StudioPlanEntitlement, locale: "nl" | "en" = "nl"): string {
  if (plan.id === "free") {
    return locale === "nl" ? "Geen maandelijkse HC. Losse pakketten blijven mogelijk." : "No monthly HC. Credit packs remain available.";
  }
  const included = customerFacingIncludedMonthlyHc(plan.id);
  return locale === "nl"
    ? `${included.toLocaleString("nl-NL")} HC per maand inbegrepen in de centrale wallet.`
    : `${included.toLocaleString("en-GB")} HC a month included in the central wallet.`;
}

export function studioHcPacks() {
  return STUDIO_HC_PACK_CATALOG.map((pack) => ({
    id: pack.id,
    hcGrant: pack.hcGrant,
    priceEur: pack.priceEur,
  }));
}
