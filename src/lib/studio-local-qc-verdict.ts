/**
 * Local QC outcomes. Uncertain findings never become PASS.
 */

import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";

export type LocalQcStatus = "PASS" | "FAIL" | "NEEDS_HUMAN_REVIEW" | "NOT_RUN";

export function localQcStatusFromFindings(findings: PlateQcFinding[] | null | undefined): LocalQcStatus {
  if (!findings) return "NOT_RUN";
  if (findings.length === 0) return "NOT_RUN";
  if (findings.some((finding) => finding.verdict === "fail")) return "FAIL";
  if (findings.some((finding) => finding.verdict === "needs_human")) return "NEEDS_HUMAN_REVIEW";
  if (findings.every((finding) => finding.verdict === "pass")) return "PASS";
  return "NEEDS_HUMAN_REVIEW";
}

export function uncertainNeverPasses(status: LocalQcStatus): boolean {
  return status !== "PASS";
}

export function approvalBlockedByLocalQc(status: LocalQcStatus): boolean {
  return status !== "PASS";
}

export type QcScorecard = {
  datasetSize: number;
  correctImages: number;
  defectiveImages: number;
  truePositives: number;
  trueNegatives: number;
  falsePositives: number;
  falseNegatives: number;
  detectionRate: number;
  falsePositiveRate: number;
  falseNegativeRate: number;
  uncertainRate: number;
  method: string;
  costUsd: 0;
};

export function scoreLocalQc(rows: Array<{ approved: boolean; status: LocalQcStatus }>, method: string): QcScorecard {
  const datasetSize = rows.length;
  const correctImages = rows.filter((row) => row.approved).length;
  const defectiveImages = rows.filter((row) => !row.approved).length;
  const truePositives = rows.filter((row) => !row.approved && row.status === "FAIL").length;
  const trueNegatives = rows.filter((row) => row.approved && row.status === "PASS").length;
  const falsePositives = rows.filter((row) => row.approved && row.status === "FAIL").length;
  const falseNegatives = rows.filter((row) => !row.approved && row.status === "PASS").length;
  const uncertain = rows.filter((row) => row.status === "NEEDS_HUMAN_REVIEW" || row.status === "NOT_RUN").length;
  return {
    datasetSize,
    correctImages,
    defectiveImages,
    truePositives,
    trueNegatives,
    falsePositives,
    falseNegatives,
    detectionRate: defectiveImages ? truePositives / defectiveImages : 0,
    falsePositiveRate: correctImages ? falsePositives / correctImages : 0,
    falseNegativeRate: defectiveImages ? falseNegatives / defectiveImages : 0,
    uncertainRate: datasetSize ? uncertain / datasetSize : 0,
    method,
    costUsd: 0,
  };
}
