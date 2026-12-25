/**
 * Internal production budgets. Unknown cost stays unknown.
 * A customer is never charged for an internal repair or a budget stop.
 */

export type CostCertainty = "estimated" | "calculated" | "confirmed" | "invoiced" | "unknown" | "free";

export type CostAmount = {
  usd: number | null;
  certainty: CostCertainty;
};

export type ProductionBudget = {
  chatUsd: number;
  preproductionUsd: number;
  imageAnalysisUsd: number;
  qcUsd: number;
  repairUsd: number;
  animationUsd: number;
  lipsyncUsd: number;
  finalQcUsd: number;
  totalUsd: number;
};

export const DEFAULT_PRODUCTION_BUDGET: ProductionBudget = {
  chatUsd: 0.4,
  preproductionUsd: 0.8,
  imageAnalysisUsd: 0.3,
  qcUsd: 0.25,
  repairUsd: 0.8,
  animationUsd: 4,
  lipsyncUsd: 1.2,
  finalQcUsd: 0.2,
  totalUsd: 8,
};

export function knownCostUsd(amount: CostAmount): number | null {
  if (amount.certainty === "unknown" || amount.usd == null) return null;
  return amount.usd;
}

export function recordedProviderUsd(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value;
}

export function spentUsdFromLogs(rows: Array<{ estimatedUsd: number | null; actualUsd?: number | null; reused?: boolean; result?: string }>): number | null {
  let sum = 0;
  for (const row of rows) {
    if (row.reused) continue;
    const estimated = recordedProviderUsd(row.estimatedUsd);
    const actual = recordedProviderUsd(row.actualUsd);
    if (actual != null) {
      sum += estimated != null ? Math.max(actual, estimated) : actual;
      continue;
    }
    if (row.result === "started" && estimated != null) {
      sum += estimated;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(row, "actualUsd") && actual == null) return null;
    if (estimated == null) return null;
    sum += estimated;
  }
  return Math.round(sum * 10000) / 10000;
}

export function addKnownCosts(amounts: CostAmount[]): { usd: number | null; unknownCount: number } {
  let usd = 0;
  let unknownCount = 0;
  let sawKnown = false;
  for (const amount of amounts) {
    const known = knownCostUsd(amount);
    if (known == null) {
      unknownCount += 1;
      continue;
    }
    usd += known;
    sawKnown = true;
  }
  return { usd: sawKnown ? Math.round(usd * 10000) / 10000 : null, unknownCount };
}

export function budgetAllows(input: {
  spentUsd: number | null;
  reservedUsd: number;
  nextUsd: number | null;
  budgetUsd: number;
}): { allowed: boolean; reason: string } {
  if (input.nextUsd == null || input.spentUsd == null) {
    return { allowed: false, reason: "UNKNOWN_COST_BLOCKS_PAID_CALL" };
  }
  if (input.spentUsd + input.reservedUsd + input.nextUsd > input.budgetUsd) {
    return { allowed: false, reason: "BUDGET_EXCEEDED" };
  }
  return { allowed: true, reason: "WITHIN_BUDGET" };
}

export function customerChargeForInternalRepair(): 0 {
  return 0;
}

export function qcBreakEvenUsd(input: { avoidedRepairUsd: number; qcUsd: number }): {
  advantageous: boolean;
  maxQcUsd: number;
} {
  return {
    advantageous: input.qcUsd < input.avoidedRepairUsd,
    maxQcUsd: input.avoidedRepairUsd,
  };
}
