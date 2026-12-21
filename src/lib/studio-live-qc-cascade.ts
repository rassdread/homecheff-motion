/**
 * Staged quality control.
 * needs_human is never treated as approved.
 * Paid multimodal checks stay off unless a budget is explicitly opened.
 */

import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";
import { paidMultimodalQcBudget } from "@/lib/studio-live-visual-qc";

export type QcLevel = 1 | 2 | 3 | 4;

export type QcCascadeResult = {
  levelReached: QcLevel;
  findings: PlateQcFinding[];
  autoApproved: false | true;
  needsHuman: boolean;
  paidUsd: number;
  nextAction: "pass_local" | "compare_reference" | "budgeted_multimodal" | "human_review" | "fail";
};

export function needsHumanNeverApproves(findings: PlateQcFinding[]): boolean {
  return findings.some((finding) => finding.verdict === "needs_human" || finding.verdict === "fail");
}

export function cascadeQc(input: {
  local: PlateQcFinding[];
  reference?: PlateQcFinding[];
  multimodal?: PlateQcFinding[];
  budgetUsd?: number;
  allowPaid?: boolean;
}): QcCascadeResult {
  const findings = [...input.local, ...(input.reference ?? [])];
  if (findings.some((finding) => finding.verdict === "fail")) {
    return { levelReached: input.reference?.length ? 2 : 1, findings, autoApproved: false, needsHuman: findings.some((finding) => finding.verdict === "needs_human"), paidUsd: 0, nextAction: "fail" };
  }
  const uncertain = findings.some((finding) => finding.verdict === "needs_human");
  if (!uncertain) {
    return { levelReached: input.reference?.length ? 2 : 1, findings, autoApproved: true, needsHuman: false, paidUsd: 0, nextAction: "pass_local" };
  }
  const budget = paidMultimodalQcBudget(1);
  const paidOpen = input.allowPaid === true && (input.budgetUsd ?? 0) >= budget.usd;
  if (paidOpen && input.multimodal?.length) {
    const merged = [...findings, ...input.multimodal];
    if (merged.some((finding) => finding.verdict === "fail")) {
      return { levelReached: 3, findings: merged, autoApproved: false, needsHuman: merged.some((finding) => finding.verdict === "needs_human"), paidUsd: budget.usd, nextAction: "fail" };
    }
    if (merged.some((finding) => finding.verdict === "needs_human")) {
      return { levelReached: 4, findings: merged, autoApproved: false, needsHuman: true, paidUsd: budget.usd, nextAction: "human_review" };
    }
    return { levelReached: 3, findings: merged, autoApproved: true, needsHuman: false, paidUsd: budget.usd, nextAction: "pass_local" };
  }
  return { levelReached: 4, findings, autoApproved: false, needsHuman: true, paidUsd: 0, nextAction: "human_review" };
}

export function recurringQcCost(input: { images: number; doubtImages?: number; paidAllowed?: boolean }): {
  localUsd: number;
  paidUsd: number;
  totalUsd: number;
  blindSetIncluded: false;
} {
  const localUsd = Math.round(Math.max(0, input.images) * 0.0018 * 10000) / 10000;
  const paidUsd = input.paidAllowed ? Math.round(Math.max(0, input.doubtImages ?? 0) * 0.012 * 10000) / 10000 : 0;
  return { localUsd, paidUsd, totalUsd: Math.round((localUsd + paidUsd) * 10000) / 10000, blindSetIncluded: false };
}
