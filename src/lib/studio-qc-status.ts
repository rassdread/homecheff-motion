/**
 * Uppercase QC labels for owner reports.
 * Uncertain and human review never become an automatic pass.
 */

export type LiveQcVerdict = "pass" | "fail" | "uncertain" | "needs_human" | "not_run";
export type ReportQcStatus = "PASS" | "FAIL" | "UNCERTAIN" | "NEEDS_HUMAN_REVIEW" | "NOT_RUN";

export function reportQcStatus(verdict: LiveQcVerdict): ReportQcStatus {
  if (verdict === "pass") return "PASS";
  if (verdict === "fail") return "FAIL";
  if (verdict === "uncertain") return "UNCERTAIN";
  if (verdict === "needs_human") return "NEEDS_HUMAN_REVIEW";
  return "NOT_RUN";
}

export function qcAutoPassAllowed(verdicts: LiveQcVerdict[]): boolean {
  return verdicts.length > 0 && verdicts.every((verdict) => verdict === "pass");
}

export function qcBlocksAutomaticPass(verdict: LiveQcVerdict): boolean {
  return verdict !== "pass";
}

/** Customer-facing label. Anything other than a clear pass or fail waits for a person. */
export function customerQcStatus(verdict: LiveQcVerdict): "PASS" | "FAIL" | "NEEDS_REVIEW" {
  if (verdict === "pass") return "PASS";
  if (verdict === "fail") return "FAIL";
  return "NEEDS_REVIEW";
}
