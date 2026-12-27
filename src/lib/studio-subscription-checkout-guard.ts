/**
 * New subscription checkout may only start when the live Stripe Price amount
 * matches the published NL B2C catalog. Legacy Price IDs stay unchanged.
 */

import { STUDIO_NL_TARGET_CATALOG, type StudioNlTargetPlanKey } from "@/lib/studio-nl-b2c-catalog";
import { subscriptionYearlyPriceEur } from "@/lib/studio-subscription-prices";

export const SUBSCRIPTION_CHECKOUT_PRICE_MISMATCH = "SUBSCRIPTION_CHECKOUT_PRICE_MISMATCH";
export const SUBSCRIPTION_CHECKOUT_PAUSED = "SUBSCRIPTION_CHECKOUT_PAUSED";
export const STUDIO_SUBSCRIPTION_CHECKOUT_FLAG = "STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED";
export const STUDIO_SUBSCRIPTION_YEARLY_CHECKOUT_FLAG = "STUDIO_SUBSCRIPTION_YEARLY_CHECKOUT_ENABLED";

function envFlagOn(value: string | undefined): boolean {
  const flag = value?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "on";
}

/**
 * New monthly subscription checkout stays closed until the owner reopens it.
 * Pack checkout is a separate gate. Yearly checkout stays independent so a
 * missing annual Price ID cannot block the monthly opening.
 */
export function isNewStudioSubscriptionCheckoutEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return envFlagOn(env[STUDIO_SUBSCRIPTION_CHECKOUT_FLAG]);
}

export function isNewStudioYearlyCheckoutEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return isNewStudioSubscriptionCheckoutEnabled(env) && envFlagOn(env[STUDIO_SUBSCRIPTION_YEARLY_CHECKOUT_FLAG]);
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
