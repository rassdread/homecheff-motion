/**
 * A paid order needs a server-side approval of one unchanged proposal.
 * A finished order does not leave budget for a different order.
 */

export type ProductionApproval = {
  id: string;
  customerId: string;
  projectId: string;
  versionId: string;
  parts: string[];
  referenceIds: string[];
  contentHash: string;
  ceilingUsd: number;
  expiresAt: string;
  consumedAt: string | null;
  orderKey: string | null;
};

function sameSet(left: string[], right: string[]): boolean {
  const a = [...left].sort();
  const b = [...right].sort();
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function matchProductionApproval(input: {
  approvals: ProductionApproval[];
  now: string;
  customerId: string;
  projectId: string;
  versionId: string;
  parts: string[];
  referenceIds: string[];
  contentHash: string;
  costUsd: number;
}): { ok: true; approval: ProductionApproval } | { ok: false; code: string } {
  const same = input.approvals.filter((approval) =>
    approval.customerId === input.customerId
    && approval.projectId === input.projectId
    && approval.versionId === input.versionId
    && approval.contentHash === input.contentHash
    && sameSet(approval.parts, input.parts)
    && sameSet(approval.referenceIds, input.referenceIds));
  if (same.length === 0) return { ok: false, code: "APPROVAL_REQUIRED" };
  const open = same.find((approval) => approval.consumedAt == null && approval.expiresAt > input.now);
  if (!open) {
    if (same.some((approval) => approval.consumedAt != null)) return { ok: false, code: "APPROVAL_USED" };
    return { ok: false, code: "APPROVAL_EXPIRED" };
  }
  if (!(input.costUsd > 0) || input.costUsd > open.ceilingUsd) return { ok: false, code: "BUDGET_EXCEEDED" };
  return { ok: true, approval: open };
}
