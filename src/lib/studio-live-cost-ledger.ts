/**
 * Future production costs stay classified.
 * Unknown is never stored as zero. Local QC is not treated as free in production.
 */

export type CostClass =
  | "reserved"
  | "charged"
  | "estimated"
  | "refunded"
  | "rejected_generation"
  | "internal_repair"
  | "development";

export type LedgerLine = {
  id: string;
  projectId: string | null;
  provider: string;
  purpose: string;
  usd: number | null;
  credits: number | null;
  costClass: CostClass;
  certainty: "estimated" | "calculated" | "confirmed" | "unknown";
};

/** Render worker share used when a local check later runs on the production server. */
export const PRODUCTION_QC_USD_PER_IMAGE = 0.0018;
export const PRODUCTION_INFRA_USD_PER_MINUTE = 0.004;
export const STORAGE_USD_PER_GB_MONTH = 0.023;
export const NOTIFICATION_USD_PER_MESSAGE = 0.0004;
export const CHAT_USD_PER_1K_CHARS = 0.002;
export const ORCHESTRATION_USD_PER_STEP = 0.0003;

export function localQcProductionCost(imageCount: number): { usd: number; certainty: "estimated"; note: string } {
  const count = Math.max(0, imageCount);
  return {
    usd: Math.round(count * PRODUCTION_QC_USD_PER_IMAGE * 10000) / 10000,
    certainty: "estimated",
    note: "Lokale beeldcontrole gebruikt CPU op de productieserver. Geen externe API-factuur betekent niet dat de controle kosteloos is.",
  };
}

export function classifyProviderEvent(input: {
  status: string;
  isEstimated: boolean;
  refunded?: boolean;
  rejected?: boolean;
  repair?: boolean;
  development?: boolean;
}): CostClass {
  if (input.development) return "development";
  if (input.repair) return "internal_repair";
  if (input.refunded) return "refunded";
  if (input.rejected || input.status === "failed") return "rejected_generation";
  if (input.status === "running" || input.status === "pending") return "reserved";
  if (input.isEstimated) return "estimated";
  return "charged";
}

export function chatCostUsd(characterCount: number): number {
  return Math.round(Math.max(0, characterCount) / 1000 * CHAT_USD_PER_1K_CHARS * 10000) / 10000;
}

export function sumLedger(lines: LedgerLine[]): { knownUsd: number; unknownCount: number } {
  let knownUsd = 0;
  let unknownCount = 0;
  for (const line of lines) {
    if (line.usd == null || line.certainty === "unknown") unknownCount += 1;
    else knownUsd += line.usd;
  }
  return { knownUsd: Math.round(knownUsd * 10000) / 10000, unknownCount };
}
