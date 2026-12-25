/**
 * Durable live QC records.
 * Unknown provider cost stays unknown. A missing mascot detection is not a people-count fail.
 */

export type LiveQcResult =
  | "PROVEN_PASS"
  | "PROVEN_FAIL"
  | "INCONCLUSIVE"
  | "UNMEASURED"
  | "MANUAL_REVIEW_REQUIRED";

export type LiveQcRecord = {
  jobId: string;
  projectId: string;
  sceneId: string;
  assetId: string | null;
  mediaUrl: string | null;
  method: string;
  model: string | null;
  properties: string[];
  result: LiveQcResult;
  reason: string;
  confidence: number | null;
  uncertainty: string | null;
  at: string;
  providerCostUsd: number | null;
  userAction: string | null;
};

export function qcResultFromVerdict(verdict: string): LiveQcResult {
  if (verdict === "pass") return "PROVEN_PASS";
  if (verdict === "fail") return "PROVEN_FAIL";
  if (verdict === "needs_human") return "MANUAL_REVIEW_REQUIRED";
  return "INCONCLUSIVE";
}

export function liveQcRecord(input: {
  jobId: string;
  projectId: string;
  sceneId: string;
  assetId?: string | null;
  mediaUrl?: string | null;
  method: string;
  model?: string | null;
  properties?: string[];
  verdict: string;
  reason: string;
  confidence?: number | null;
  uncertainty?: string | null;
  providerCostUsd?: number | null;
  userAction?: string | null;
  at?: string;
}): LiveQcRecord {
  return {
    jobId: input.jobId,
    projectId: input.projectId,
    sceneId: input.sceneId,
    assetId: input.assetId ?? null,
    mediaUrl: input.mediaUrl ?? null,
    method: input.method,
    model: input.model ?? null,
    properties: input.properties ?? [],
    result: qcResultFromVerdict(input.verdict),
    reason: input.reason,
    confidence: input.confidence ?? null,
    uncertainty: input.uncertainty ?? null,
    at: input.at ?? new Date().toISOString(),
    providerCostUsd: input.providerCostUsd ?? null,
    userAction: input.userAction ?? null,
  };
}

export function customerQcSummary(records: LiveQcRecord[] | undefined, error?: string | null): string {
  const fail = [...(records ?? [])].reverse().find((record) => record.result === "PROVEN_FAIL");
  if (fail && error === "PLATE_QC_FAILED") return fail.reason;
  if (fail && !error) return fail.reason;
  const review = records?.find((record) => record.result === "MANUAL_REVIEW_REQUIRED" || record.result === "INCONCLUSIVE");
  if (review) return review.reason;
  if (error === "PLATE_QC_FAILED") {
    return "De productie stopte bij de plaatcontrole. De oorspronkelijke multimodale foutreden is niet bewaard.";
  }
  return "";
}
