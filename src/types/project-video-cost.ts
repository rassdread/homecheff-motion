import type { CostAccuracy } from "@/server/provider-cost/cost-event-types";

export type ProjectVideoCostProviderEvent = {
  id: string;
  provider: string;
  actionType: string;
  status: string;
  unitsUsed: number | null;
  unitType: string;
  totalCostUsd: number | null;
  isEstimated: boolean;
  costAccuracy: CostAccuracy;
  completedAt: string | null;
  relatedJobId: string | null;
};

export type ProjectVideoCostSummary = {
  creditsUsed: number;
  grossPriceEur: number;
  netPriceEur: number;
  isAdminFree: boolean;
  isEstimated: boolean;
  costAccuracy: CostAccuracy;
  eventCount: number;
  billingEventCount: number;
  status: "pending" | "partial" | "complete";
  /** Admin-only fields */
  internalCostUsd?: number;
  internalCostEur?: number;
  marginEur?: number;
  marginPercent?: number;
  exactCostUsd?: number;
  estimatedCostUsd?: number;
  providerEvents?: ProjectVideoCostProviderEvent[];
  /** Canonical customer HC when the project stores a comedy run. Provider units are not this number. */
  productionHc?: number;
  stillHc?: number;
  /** Catalog pack price for the HC used. This is not money received. */
  packSalesValueEur?: number;
  /** Null when no customer invoice exists. Do not treat that as €0. */
  receivedRevenueEur?: number | null;
  /** Null when the provider invoice is missing. */
  invoicedProviderUsd?: number | null;
  /** Null when no calculated provider amount is stored. */
  calculatedProviderUsd?: number | null;
  /** Admin-only — OpenAI / ElevenLabs / Vidu / storage breakdown */
  costByProviderUsd?: {
    openai: number;
    elevenlabs: number;
    vidu: number;
    storage: number;
    other: number;
  };
};
