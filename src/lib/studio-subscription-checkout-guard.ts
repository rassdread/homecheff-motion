/**
 * New subscription checkout may only start when the live Stripe Price amount
 * matches the published NL B2C catalog. Legacy Price IDs stay unchanged.
 */

import { STUDIO_NL_TARGET_CATALOG, type StudioNlTargetPlanKey } from "@/lib/studio-nl-b2c-catalog";
import { subscriptionYearlyPriceEur } from "@/lib/studio-subscription-prices";

export const SUBSCRIPTION_CHECKOUT_PRICE_MISMATCH = "SUBSCRIPTION_CHECKOUT_PRICE_MISMATCH";
export const SUBSCRIPTION_CHECKOUT_PAUSED = "SUBSCRIPTION_CHECKOUT_PAUSED";
export const STUDIO_SUBSCRIPTION_CHECKOUT_FLAG = "STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED";

/**
 * New subscription checkout stays closed until the owner reopens it.
 * Pack checkout is a separate gate. Public acquisition alone is not enough:
 * catalog HC is not advertised as delivered, yearly central prices are unproven,
 * and remaining privacy blockers still prevent paid-customer certification.
 */
export function isNewStudioSubscriptionCheckoutEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const flag = env[STUDIO_SUBSCRIPTION_CHECKOUT_FLAG]?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "on";
}

export function publishedSubscriptionAmountCents(
  plan: StudioNlTargetPlanKey,
  interval: "monthly" | "yearly",
): number {
  const monthly = STUDIO_NL_TARGET_CATALOG[plan].grossConsumerPriceEur;
  const amount = interval === "yearly" ? subscriptionYearlyPriceEur(monthly) : monthly;
  return Math.round(amount * 100);
}

export function stripeAmountMatchesPublishedCatalog(input: {
  plan: string;
  interval: "monthly" | "yearly";
  stripeUnitAmount: number | null | undefined;
}): boolean {
  if (input.plan !== "creator" && input.plan !== "pro" && input.plan !== "studio") return false;
  if (input.stripeUnitAmount == null) return false;
  return input.stripeUnitAmount === publishedSubscriptionAmountCents(input.plan, input.interval);
}
