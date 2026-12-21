/**
 * VIP26 series participation.
 * Existing VIP26 prices and rights stay unchanged.
 * This proposition stays inactive until a business decision.
 */

export type Vip26ParticipationRules = {
  requireActiveVip26: boolean;
  requireBusinessProfile: boolean;
  requireRealOffer: boolean;
  requireReferences: boolean;
  requirePermission: boolean;
  requireHomecheffApproval: boolean;
  publicActivation: false;
  automaticGuarantee: false;
  customerHcCharge: false;
  marketingBudgetSeparate: true;
};

export const DEFAULT_VIP26_SERIES_RULES: Vip26ParticipationRules = {
  requireActiveVip26: true,
  requireBusinessProfile: true,
  requireRealOffer: true,
  requireReferences: true,
  requirePermission: true,
  requireHomecheffApproval: true,
  publicActivation: false,
  automaticGuarantee: false,
  customerHcCharge: false,
  marketingBudgetSeparate: true,
};

export type Vip26Application = {
  id: string;
  ownerId: string;
  businessName: string;
  region: string;
  category: string;
  status: "interest" | "submitted" | "homecheff_review" | "approved" | "declined";
  marketingBudget: true;
  customerHcReserved: 0;
};

export function vip26SeriesPubliclyActive(rules = DEFAULT_VIP26_SERIES_RULES): boolean {
  return rules.publicActivation;
}

export function evaluateVip26Eligibility(input: {
  activeVip26: boolean;
  businessProfileComplete: boolean;
  realOfferAvailable: boolean;
  referencesAvailable: boolean;
  permissionRecorded: boolean;
  homecheffApproved: boolean;
  rules?: Vip26ParticipationRules;
}): { eligible: boolean; missing: string[]; guaranteed: false } {
  const rules = input.rules ?? DEFAULT_VIP26_SERIES_RULES;
  const missing: string[] = [];
  if (rules.requireActiveVip26 && !input.activeVip26) missing.push("active_vip26");
  if (rules.requireBusinessProfile && !input.businessProfileComplete) missing.push("business_profile");
  if (rules.requireRealOffer && !input.realOfferAvailable) missing.push("real_offer");
  if (rules.requireReferences && !input.referencesAvailable) missing.push("references");
  if (rules.requirePermission && !input.permissionRecorded) missing.push("permission");
  if (rules.requireHomecheffApproval && !input.homecheffApproved) missing.push("homecheff_approval");
  return { eligible: missing.length === 0, missing, guaranteed: false };
}

export function preventDuplicateSeriesClaim(existingIds: string[], nextId: string): boolean {
  return !existingIds.includes(nextId);
}

export function customerHcProtectedForVip26Production(): { reserved: 0; consumed: 0; marketingBudget: true } {
  return { reserved: 0, consumed: 0, marketingBudget: true };
}
