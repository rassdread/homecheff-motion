/**
 * Server-side production statuses.
 * Open mandatory QC never auto-releases a production.
 */

export const PRODUCTION_STATUSES = [
  "in_progress",
  "automatic_check",
  "targeted_repair",
  "internal_review_needed",
  "ready_for_customer_review",
  "customer_change_requested",
  "approval_received",
  "final_check",
  "finally_approved",
  "blocked",
] as const;

export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

export const PRODUCTION_STATUS_LABELS: Record<ProductionStatus, string> = {
  in_progress: "In behandeling",
  automatic_check: "Automatische controle",
  targeted_repair: "Gericht herstel",
  internal_review_needed: "Interne beoordeling nodig",
  ready_for_customer_review: "Gereed voor klantcontrole",
  customer_change_requested: "Klantaanpassing aangevraagd",
  approval_received: "Goedkeuring ontvangen",
  final_check: "Eindcontrole",
  finally_approved: "Definitief goedgekeurd",
  blocked: "Geblokkeerd",
};

export function resolveInternalQcFlags(input: {
  hasFail: boolean;
  needsHuman: boolean;
  mandatoryOpen: boolean;
}): { internalQcPassed: boolean; qcNeedsReview: boolean; status: ProductionStatus } {
  if (input.hasFail) {
    return { internalQcPassed: false, qcNeedsReview: true, status: "targeted_repair" };
  }
  if (input.needsHuman || input.mandatoryOpen) {
    return { internalQcPassed: false, qcNeedsReview: true, status: "internal_review_needed" };
  }
  return { internalQcPassed: true, qcNeedsReview: false, status: "ready_for_customer_review" };
}

export function contradictoryQcFlags(internalQcPassed: boolean | undefined, qcNeedsReview: boolean | undefined): boolean {
  return internalQcPassed === true && qcNeedsReview === true;
}

export function mayAutoRelease(input: { internalQcPassed?: boolean; qcNeedsReview?: boolean; status?: string }): boolean {
  if (contradictoryQcFlags(input.internalQcPassed, input.qcNeedsReview)) return false;
  if (input.qcNeedsReview) return false;
  if (input.internalQcPassed !== true) return false;
  return input.status === "awaiting_first_approval" || input.status === "awaiting_final_approval" || input.status === "ready_for_customer_review";
}

export function customerApprovalBlockedByQc(input: { internalQcPassed?: boolean; qcNeedsReview?: boolean }): boolean {
  return input.internalQcPassed !== true || input.qcNeedsReview === true;
}
