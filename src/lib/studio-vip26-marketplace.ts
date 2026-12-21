/**
 * Maps existing marketplace seller subscriptions onto the inactive series guest role.
 * This does not create a second VIP26 billing system.
 */

export function marketplaceSellerEligibleForSeries(input: {
  hasSellerProfile: boolean;
  subscriptionActive: boolean;
  publicActivation: boolean;
}): { eligible: boolean; reason: string; customerHc: 0; marketingBudget: true } {
  if (!input.publicActivation) {
    return { eligible: false, reason: "public_activation_closed", customerHc: 0, marketingBudget: true };
  }
  if (!input.hasSellerProfile) {
    return { eligible: false, reason: "seller_profile_required", customerHc: 0, marketingBudget: true };
  }
  if (!input.subscriptionActive) {
    return { eligible: false, reason: "active_subscription_required", customerHc: 0, marketingBudget: true };
  }
  return { eligible: true, reason: "marketplace_seller", customerHc: 0, marketingBudget: true };
}
