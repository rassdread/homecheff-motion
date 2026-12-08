/** Admin actions stay free for the user. Provider cost is still recorded on the existing cost event. */
export function adminProviderCostMetadata(adminBypass: boolean): Record<string, unknown> {
  if (!adminBypass) return {};
  return {
    userChargeCredits: 0,
    billingExemption: "ADMIN",
    currency: "USD",
  };
}
