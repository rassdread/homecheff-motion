/**
 * Wizard credit pre-flight — validates total price before analysis/render pipeline starts.
 * Server-side reserve/capture/refund remains in studio-credit-authorization + premium vision billing.
 */

import type { WizardWorkflowPrice } from "@/lib/wizard-workflow-pricing";

export type WizardCreditTransactionStatus =
  | "pending"
  | "reserved"
  | "completed"
  | "refunded"
  | "failed";

export type WizardCreditTransactionMetadata = {
  workflowType: string;
  totalCredits: number;
  analysisCreditsIncluded: number;
  renderCreditsIncluded: number;
  cachedAnalysesUsed: number;
  referencesCount: number;
  status: WizardCreditTransactionStatus;
  transactionId: string;
  failureReason?: string;
  adminBypass: boolean;
};

export type WizardCreditReservationResult =
  | { ok: true; metadata: WizardCreditTransactionMetadata }
  | { ok: false; code: "insufficient_credits"; required: number; available: number };

function createTransactionId(): string {
  return `wiz_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export type CanonicalWizardGateStatus = "idle" | "loading" | "ready" | "error" | "admin";

export type CanonicalWizardGate = {
  status: CanonicalWizardGateStatus;
  allowed: boolean;
};

/**
 * Click eligibility follows the canonical server preview.
 * HC and legacy credits are never compared as the same number.
 */
export function resolveCanonicalWizardEligibility(
  gates: CanonicalWizardGate[],
): { ok: true } | { ok: false; code: "pending" | "unavailable" | "insufficient" } {
  if (gates.some((gate) => gate.status === "admin")) {
    return { ok: true };
  }
  if (gates.length === 0 || gates.some((gate) => gate.status === "idle" || gate.status === "loading")) {
    return { ok: false, code: "pending" };
  }
  if (gates.some((gate) => gate.status !== "ready")) {
    return { ok: false, code: "unavailable" };
  }
  if (gates.some((gate) => !gate.allowed)) {
    return { ok: false, code: "insufficient" };
  }
  return { ok: true };
}

export function resolveWizardClickEligibility(input: {
  admin: boolean;
  quoteReady: boolean;
  analysisNeeded: boolean;
  render: { status: CanonicalWizardGateStatus; allowed: boolean };
  analysis: { status: CanonicalWizardGateStatus; allowed: boolean };
}): { ok: true; gate: "admin" | "allowed" } | { ok: false; code: "pending" | "unavailable" | "insufficient" } {
  if (input.admin) {
    return { ok: true, gate: "admin" };
  }
  if (!input.quoteReady) {
    return { ok: false, code: "pending" };
  }
  const gates: CanonicalWizardGate[] = [input.render];
  if (input.analysisNeeded) {
    gates.push(input.analysis);
  }
  const result = resolveCanonicalWizardEligibility(gates);
  if (!result.ok) {
    return result;
  }
  return { ok: true, gate: "allowed" };
}

export function validateWizardCreditReservation(input: {
  price: WizardWorkflowPrice;
  creditsAvailable: number;
}): WizardCreditReservationResult {
  if (input.price.adminBypass || !input.price.requiresPayment) {
    return {
      ok: true,
      metadata: buildWizardCreditTransactionMetadata(input.price, "reserved"),
    };
  }

  if (input.creditsAvailable < input.price.totalCredits) {
    return {
      ok: false,
      code: "insufficient_credits",
      required: input.price.totalCredits,
      available: input.creditsAvailable,
    };
  }

  return {
    ok: true,
    metadata: buildWizardCreditTransactionMetadata(input.price, "reserved"),
  };
}

export function buildWizardCreditTransactionMetadata(
  price: WizardWorkflowPrice,
  status: WizardCreditTransactionStatus,
  failureReason?: string
): WizardCreditTransactionMetadata {
  return {
    workflowType: price.workflowType,
    totalCredits: price.totalCredits,
    analysisCreditsIncluded: price.analysisCredits,
    renderCreditsIncluded: price.renderCredits,
    cachedAnalysesUsed: price.cachedAnalysesUsed,
    referencesCount: price.referenceCount,
    status,
    transactionId: createTransactionId(),
    failureReason,
    adminBypass: price.adminBypass,
  };
}

export function markWizardTransactionCompleted(
  metadata: WizardCreditTransactionMetadata
): WizardCreditTransactionMetadata {
  return { ...metadata, status: "completed", failureReason: undefined };
}

export function markWizardTransactionRefunded(
  metadata: WizardCreditTransactionMetadata,
  failureReason: string
): WizardCreditTransactionMetadata {
  return { ...metadata, status: "refunded", failureReason };
}
