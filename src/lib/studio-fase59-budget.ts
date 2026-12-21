/**
 * Phase 5.9A shared preproduction budget.
 * Conservative estimates are used when the provider returns no billed amount.
 * Motion, lipsync and customer HC stay outside this budget.
 */

import { budgetAllows } from "@/lib/studio-live-cost-guard";

export const FASE59_MAXIMUM_USD = 2;
export const FASE59_CONSERVATIVE_PLATE_USD = 0.12;
export const FASE59_CONSERVATIVE_VOICE_USD = 0.05;
export const FASE59_CONSERVATIVE_VISION_USD = 0.02;

export type Fase59LedgerRow = {
  purpose: string;
  shotId?: string;
  estimatedUsd: number;
  measuredUsd: number | null;
  actualUsd: number | null;
};

export function fase59SpentUsd(rows: Fase59LedgerRow[]): number {
  return rows.reduce((sum, row) => sum + (row.measuredUsd ?? row.estimatedUsd), 0);
}

export function fase59Allows(rows: Fase59LedgerRow[], nextUsd: number): { allowed: boolean; reason: string; remainingUsd: number } {
  const spentUsd = fase59SpentUsd(rows);
  const decision = budgetAllows({ spentUsd, reservedUsd: 0, nextUsd, budgetUsd: FASE59_MAXIMUM_USD });
  return {
    allowed: decision.allowed,
    reason: decision.reason,
    remainingUsd: Math.round((FASE59_MAXIMUM_USD - spentUsd) * 10000) / 10000,
  };
}

export function fase59ConservativePlan() {
  const group = FASE59_CONSERVATIVE_PLATE_USD;
  const clothing = 9 * FASE59_CONSERVATIVE_PLATE_USD;
  const flashback = 5 * FASE59_CONSERVATIVE_PLATE_USD;
  const voice = FASE59_CONSERVATIVE_VOICE_USD;
  const planned = Math.round((group + clothing + flashback + voice) * 10000) / 10000;
  return {
    maximumUsd: FASE59_MAXIMUM_USD,
    groupPlateUsd: group,
    clothingPlates: 10,
    flashbackPlates: 5,
    plannedUsd: planned,
    repairReserveUsd: Math.round((FASE59_MAXIMUM_USD - planned) * 10000) / 10000,
    motionIncluded: false,
    lipsyncIncluded: false,
    customerHc: false,
  };
}
