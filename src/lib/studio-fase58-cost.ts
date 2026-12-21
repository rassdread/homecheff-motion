/**
 * Phase 5.8 cost scenarios.
 * Unknown amounts stay unknown. Repair reserve is not double-counted with actual repair.
 */

import { customerPriceFromCogs } from "@/lib/studio-live-cost-split";

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export type CostLine = {
  id: string;
  usd: number | null;
  certainty: "measured" | "estimated" | "unknown" | "verified";
};

export function unknownIsNotZero(line: CostLine): boolean {
  return line.certainty !== "unknown" || line.usd == null;
}

export function fase58EpisodeScenarios(input: {
  firstEpisodeUsd: number;
  sequelUsd: number;
  outfitChangeUsd: number;
  newEntrepreneurUsd: number;
  newLocationUsd: number;
  reusedCommercialUsd: number;
  vip26Usd: number;
  normalCustomerUsd: number;
}) {
  const rows = [
    { id: "first", usd: input.firstEpisodeUsd },
    { id: "sequel_existing_characters", usd: input.sequelUsd },
    { id: "sequel_new_outfits", usd: round4(input.sequelUsd + input.outfitChangeUsd) },
    { id: "sequel_new_entrepreneur", usd: round4(input.sequelUsd + input.newEntrepreneurUsd) },
    { id: "new_business_location", usd: round4(input.sequelUsd + input.newLocationUsd) },
    { id: "reused_commercial", usd: input.reusedCommercialUsd },
    { id: "vip26_marketing", usd: input.vip26Usd },
    { id: "normal_paying_customer", usd: input.normalCustomerUsd },
  ];
  return {
    rows,
    volumes: [10, 25, 50, 100].map((count) => ({
      count,
      sequelUsd: round4(input.sequelUsd * count),
      vip26Usd: round4(input.vip26Usd * count),
    })),
    prices: rows.map((row) => ({
      id: row.id,
      margins: [0.5, 0.55, 0.6, 0.65].map((margin) => customerPriceFromCogs(row.usd, margin)),
    })),
    vat: "unknown" as const,
    transactionFees: "unknown" as const,
    pricesActivated: false,
  };
}

export function repairReserveFromMeasurements(input: {
  observedRepairUsd: number[];
  fallbackUsd: number;
}): { usd: number; certainty: "measured" | "estimated"; sample: number } {
  if (!input.observedRepairUsd.length) {
    return { usd: input.fallbackUsd, certainty: "estimated", sample: 0 };
  }
  const avg = input.observedRepairUsd.reduce((sum, value) => sum + value, 0) / input.observedRepairUsd.length;
  return { usd: round4(avg), certainty: "measured", sample: input.observedRepairUsd.length };
}

export function noDoubleCount(input: { recurringUsd: number; researchUsd: number; reserveUsd: number; actualRepairUsd: number | null }): number {
  const repair = input.actualRepairUsd == null ? input.reserveUsd : input.actualRepairUsd;
  return round4(input.recurringUsd + input.researchUsd + repair);
}
