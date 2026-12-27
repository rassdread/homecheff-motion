/**
 * Owner commercial approval for Studio monthly subscriptions.
 * This record is separate from the accountant VAT confirmation.
 */

export const STUDIO_COMMERCIAL_OWNER_APPROVAL = {
  approved: true,
  approvedAt: "2026-12-27",
  approvedBy: "owner",
  monthlyCheckout: true,
  yearlyCheckout: false,
  accountantConfirmationReceived: false,
  accountantStatus: "PENDING_ACCOUNTANT_CONFIRMATION",
  vatPresentation: "INCLUSIVE_PENDING_ACCOUNTANT",
  plans: {
    creator: { monthlyPriceEur: 15, monthlyHcGrant: 900, vatInclusive: true },
    pro: { monthlyPriceEur: 29, monthlyHcGrant: 1800, vatInclusive: true },
    studio: { monthlyPriceEur: 79, monthlyHcGrant: 5000, vatInclusive: true },
  },
  preserved: [
    "existing_stripe_prices",
    "central_wallet",
    "automatic_monthly_hc_grant",
    "affiliate_distribution",
    "hc_packs",
    "intelligent_ai_director",
    "approved_intro_rates",
  ],
} as const;

export function studioOwnerMonthlyCheckoutApproved(): boolean {
  return STUDIO_COMMERCIAL_OWNER_APPROVAL.approved && STUDIO_COMMERCIAL_OWNER_APPROVAL.monthlyCheckout;
}

export function studioAccountantConfirmationReceived(): boolean {
  return STUDIO_COMMERCIAL_OWNER_APPROVAL.accountantConfirmationReceived;
}
