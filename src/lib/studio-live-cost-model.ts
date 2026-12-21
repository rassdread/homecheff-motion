/**
 * Repair-cost averages from real observations only.
 * Missing history stays labeled as insufficient, never as a made-up mean.
 */

export type CostObservation = {
  kind: "image" | "motion" | "lipsync" | "speech" | "music" | "montage" | "qc";
  firstPassApproved: boolean;
  repairAttempts: number;
  repairUsd: number;
  development: boolean;
};

export function averageRepairCost(observations: CostObservation[], kind?: CostObservation["kind"]): {
  observations: number;
  averageUsd: number | null;
  status: "observed" | "insufficient_history";
} {
  const rows = observations.filter((row) => !row.development && (!kind || row.kind === kind));
  if (rows.length < 3) return { observations: rows.length, averageUsd: null, status: "insufficient_history" };
  const total = rows.reduce((sum, row) => sum + row.repairUsd, 0);
  return { observations: rows.length, averageUsd: Math.round((total / rows.length) * 10000) / 10000, status: "observed" };
}

export function firstPassApprovalRate(observations: CostObservation[]): { observations: number; rate: number | null } {
  const rows = observations.filter((row) => !row.development);
  if (!rows.length) return { observations: 0, rate: null };
  return { observations: rows.length, rate: rows.filter((row) => row.firstPassApproved).length / rows.length };
}

export function expectedProductionCogs(input: {
  newProviderUsd: number;
  expectedRepairUsd: number | null;
  qcUsd: number;
  renderUsd: number;
  reuseSavingsUsd: number;
}): number {
  const repair = input.expectedRepairUsd ?? 0;
  return Math.max(0, input.newProviderUsd + repair + input.qcUsd + input.renderUsd - input.reuseSavingsUsd);
}
