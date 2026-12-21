/**
 * Cost model for phase 5.10A.
 * Historical reject and repair rates stay visible. Internal Studio faults are not customer charges.
 * No prices are activated.
 */

import { technicalHcFromProviderUsd, quoteMotion1080p } from "@/lib/studio-2-customer-prices";
import { TARGET_GROSS_MARGIN } from "@/lib/studio-production-pricing-observed";

export const FASE510_V9_MEASURED_USD = 1.932024;
export const FASE510_PLATE_REQUESTS = 30;
export const FASE510_FINAL_PLATES = 16;

export function fase510RepairRate(): number {
  return Math.round(((FASE510_PLATE_REQUESTS - FASE510_FINAL_PLATES) / FASE510_PLATE_REQUESTS) * 1000) / 1000;
}

export function fase510CostBreakdown() {
  const firstPassPlates = FASE510_FINAL_PLATES;
  const repairs = FASE510_PLATE_REQUESTS - FASE510_FINAL_PLATES;
  const plateUsd = 1.882024;
  const voiceUsd = 0.05;
  const repairReserve = Math.round(plateUsd * fase510RepairRate() * 10000) / 10000;
  const remainingImageUsd = 0.48;
  const remainingAudioUsd = 0.05;
  const remainingAnimationUsd = 3.33;
  const qcUsd = 0.0252;
  return {
    firstImageGenerationUsd: Math.round((plateUsd * firstPassPlates / FASE510_PLATE_REQUESTS) * 10000) / 10000,
    repairGenerationUsd: Math.round((plateUsd * repairs / FASE510_PLATE_REQUESTS) * 10000) / 10000,
    referenceProcessingUsd: 0,
    chatUsd: 0,
    speechUsd: voiceUsd,
    imageQcUsd: 0,
    audioQcUsd: 0,
    videoQcUsd: 0,
    localProcessingUsd: 0,
    providerUsd: FASE510_V9_MEASURED_USD,
    storageUsd: 0,
    notificationUsd: 0,
    motionUsd: remainingAnimationUsd,
    lipsyncUsd: 0.4,
    repairRate: fase510RepairRate(),
    repairReserveUsd: repairReserve,
    remainingImageUsd,
    remainingAudioUsd,
    remainingAnimationUsd,
    qcUsd,
    additionalThisPhaseUsd: 0,
    recurringEpisodeUsd: Math.round((0.72 + remainingAnimationUsd + repairReserve) * 10000) / 10000,
    customerPriceHc: technicalHcFromProviderUsd(0.72 + remainingAnimationUsd + repairReserve),
    targetGrossMargin: TARGET_GROSS_MARGIN,
    pricesActivated: false as const,
    firstMotionQuote: quoteMotion1080p(8),
  };
}

export function classifyCostCause(kind: "studio_fault" | "model_deviation" | "customer_wish" | "post_approval_change"): {
  chargeCustomer: boolean;
  label: string;
} {
  if (kind === "studio_fault") return { chargeCustomer: false, label: "Interne productiefout" };
  if (kind === "model_deviation") return { chargeCustomer: false, label: "Normale modelafwijking binnen herstelreserve" };
  if (kind === "customer_wish") return { chargeCustomer: true, label: "Nieuwe creatieve wens" };
  return { chargeCustomer: true, label: "Wijziging na klantgoedkeuring" };
}
