/** Which existing wallet the server will charge. Not a second price engine. */
export type StudioSpendMeter = "admin_exempt" | "central_hc" | "legacy_credits";

/**
 * Same order as authorizeStudioAction: admin exemption, then a legacy balance
 * that still covers the original credit price, then canonical central HC.
 */
export function resolveStudioSpendMeter(input: {
  role?: string | null;
  policyReason?: string | null;
  legacyCoversOriginalPrice: boolean;
  centralSpendSelected: boolean;
}): StudioSpendMeter {
  if (input.role === "admin" || input.policyReason === "admin_bypass") {
    return "admin_exempt";
  }
  if (input.legacyCoversOriginalPrice) {
    return "legacy_credits";
  }
  if (input.centralSpendSelected) {
    return "central_hc";
  }
  return "legacy_credits";
}
