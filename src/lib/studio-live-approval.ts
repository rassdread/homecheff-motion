/**
 * Two customer approval moments.
 * Motion and lipsync stay blocked until the current preproduction version is approved.
 */

export type LiveApprovalStatus =
  | "generating"
  | "awaiting_first_approval"
  | "animating"
  | "awaiting_final_approval"
  | "completed"
  | "failed"
  | "needs_review";

export type CustomerApproval = {
  approvedAt: string;
  version: number;
  quoteHash: string;
};

export type ApprovalState = {
  status: LiveApprovalStatus | string;
  quoteHash: string;
  firstApproval?: CustomerApproval | null;
  finalApproval?: CustomerApproval | null;
  savedForLater?: boolean;
  previewVersion?: number;
  internalQcPassed?: boolean;
  qcNeedsReview?: boolean;
};

export function motionAllowed(state: ApprovalState): boolean {
  return Boolean(state.firstApproval?.approvedAt)
    && state.firstApproval?.quoteHash === state.quoteHash
    && (state.status === "animating" || state.status === "generating" || state.status === "awaiting_final_approval" || state.status === "completed");
}

export function mayStartMotionForCustomer(state: ApprovalState): boolean {
  return Boolean(state.firstApproval?.approvedAt) && state.firstApproval?.quoteHash === state.quoteHash;
}

export function firstApprovalReady(state: ApprovalState): boolean {
  return state.status === "awaiting_first_approval" && state.internalQcPassed === true && state.qcNeedsReview !== true;
}

export function applyFirstApproval(state: ApprovalState, version: number): ApprovalState {
  if (state.status !== "awaiting_first_approval") {
    throw new Error("FIRST_APPROVAL_NOT_READY");
  }
  if (state.internalQcPassed !== true || state.qcNeedsReview === true) {
    throw new Error("INTERNAL_QC_REQUIRED");
  }
  return {
    ...state,
    status: "animating",
    savedForLater: false,
    firstApproval: {
      approvedAt: new Date().toISOString(),
      version,
      quoteHash: state.quoteHash,
    },
  };
}

export function applyFinalApproval(state: ApprovalState, version: number): ApprovalState {
  if (state.status !== "awaiting_final_approval") {
    throw new Error("FINAL_APPROVAL_NOT_READY");
  }
  if (!mayStartMotionForCustomer(state)) {
    throw new Error("FIRST_APPROVAL_REQUIRED");
  }
  return {
    ...state,
    status: "completed",
    finalApproval: {
      approvedAt: new Date().toISOString(),
      version,
      quoteHash: state.quoteHash,
    },
  };
}

export function saveForLater(state: ApprovalState): ApprovalState {
  if (state.status !== "awaiting_first_approval" && state.status !== "awaiting_final_approval") {
    throw new Error("NOTHING_TO_SAVE");
  }
  return { ...state, savedForLater: true };
}

export function invalidateApprovalOnNewPreproduction(state: ApprovalState, nextQuoteHash: string): ApprovalState {
  if (state.quoteHash === nextQuoteHash) return state;
  return {
    ...state,
    quoteHash: nextQuoteHash,
    firstApproval: null,
    finalApproval: null,
    savedForLater: false,
    internalQcPassed: false,
    status: "generating",
  };
}

export function customerMaySeeFinalVideo(state: ApprovalState): boolean {
  return state.status === "awaiting_final_approval" || state.status === "completed";
}

export function readyNotificationAllowed(state: ApprovalState, kind: "preproduction" | "final"): boolean {
  if (state.internalQcPassed !== true || state.qcNeedsReview === true) return false;
  if (kind === "preproduction") return state.status === "awaiting_first_approval";
  return state.status === "awaiting_final_approval" || state.status === "completed";
}
