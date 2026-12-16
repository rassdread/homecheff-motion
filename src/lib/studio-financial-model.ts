/**
 * Editable cost model for the owner. Not imported by customer pages.
 * Verified figures are the production ledger read on 2026-12-16.
 * Estimated figures are registry or list rates, not invoices.
 */

export const FINANCIAL_MODEL_VERIFIED_ON = "2026-12-16";

export const LEDGER_ESTIMATED_PROVIDER_USD = 4.9707;
export const CODE_QUOTE_PROVIDER_USD = 2.3565;
export const STORED_COMEDY_PROVIDER_USD = 2.3621;
export const LIPSYNC_RESERVATION_USD = 1.2;
export const RECONSTRUCTED_SONIC_SIX_USD = 0.3661;

export type MoneyAssumption = {
  packGrossEur: number;
  packHc: number;
  vatRate: number;
  cardPercent: number;
  cardFixedEur: number;
  usdToEur: number;
  /** The €0.32 figure was not found on a payment row. Leave null until an accountant confirms it. */
  verifiedCardFeeEur: number | null;
};

export const UNVERIFIED_PACK_ASSUMPTION: MoneyAssumption = {
  packGrossEur: 4.99,
  packHc: 250,
  vatRate: 0.21,
  cardPercent: 0.029,
  cardFixedEur: 0.25,
  usdToEur: 0.92,
  verifiedCardFeeEur: null,
};

export function netEurPerHc(input: MoneyAssumption): number {
  const vat = input.packGrossEur * input.vatRate / (1 + input.vatRate);
  const card = input.verifiedCardFeeEur ?? input.packGrossEur * input.cardPercent + input.cardFixedEur;
  return (input.packGrossEur - vat - card) / input.packHc;
}

export function grossEurPerHc(input: MoneyAssumption): number {
  return input.packGrossEur / input.packHc;
}

/** Net euro from a retail price when the customer paid through the pack. The card fee is still an assumption. */
export function retailContribution(priceEur: number, variableUsd: number, assumption: MoneyAssumption): { netEur: number; contributionEur: number; margin: number } {
  const gross = grossEurPerHc(assumption);
  const netShare = gross > 0 ? netEurPerHc(assumption) / gross : 0;
  const netEur = priceEur * netShare;
  const variableEur = variableUsd * assumption.usdToEur;
  const contributionEur = netEur - variableEur;
  return {
    netEur: Math.round(netEur * 100) / 100,
    contributionEur: Math.round(contributionEur * 100) / 100,
    margin: netEur > 0 ? Math.round((contributionEur / netEur) * 1000) / 1000 : 0,
  };
}

export function billedDuration(creativeSeconds: number, incrementSeconds: number): number {
  if (incrementSeconds <= 0) throw new Error("increment");
  return Math.ceil(creativeSeconds / incrementSeconds) * incrementSeconds;
}

/** Vidu list price fetched 2026-12-16. 1 credit = $0.005. Q3 turbo 720p = 12 credits per second. */
export const VIDU_CREDIT_USD = 0.005;
export const VIDU_Q3_TURBO_720P_CREDITS_PER_SECOND = 12;

export function motionProviderUsd(seconds: number, creditsPerSecond = VIDU_Q3_TURBO_720P_CREDITS_PER_SECOND): number {
  return round4(seconds * creditsPerSecond * VIDU_CREDIT_USD);
}

export function contributionMargin(revenueEur: number, variableEur: number): number {
  if (revenueEur <= 0) return 0;
  return (revenueEur - variableEur) / revenueEur;
}

export function markup(revenueEur: number, variableEur: number): number {
  if (variableEur <= 0) return 0;
  return (revenueEur - variableEur) / variableEur;
}

export function priceForContribution(variableEur: number, margin: number): number {
  if (margin >= 1) throw new Error("margin");
  return variableEur / (1 - margin);
}

export type ComedyScenario = {
  id: string;
  customerHc: number;
  providerUsd: number;
  internalUsd: number;
};

export function scenarioMoney(scenario: ComedyScenario, assumption: MoneyAssumption) {
  const retailEur = round2(scenario.customerHc * grossEurPerHc(assumption));
  const variableEur = round2((scenario.providerUsd + scenario.internalUsd) * assumption.usdToEur);
  const contributionEur = round2(retailEur * (1 - assumption.vatRate / (1 + assumption.vatRate)) - variableEur);
  return {
    retailEur,
    variableEur,
    contributionEur,
    contributionMargin: round4(contributionMargin(retailEur - retailEur * assumption.vatRate / (1 + assumption.vatRate), variableEur)),
    markup: round4(markup(retailEur, variableEur)),
  };
}

const LEDGER_DELTA_USD = {
  imagesNotInQuote: 0.44,
  extraVoice: 0.1782,
  lipsyncUnitDifference: -0.15,
  extraVidu: 2.02,
  musicRate: 0.046,
  sfx: 0.08,
} as const;

/** Replaces the old lipsync reservation with the reconstructed Sonic hardware cost. Not an invoice. */
export function correctedProductionQuoteUsd(baseUsd: number, sonicUsd = RECONSTRUCTED_SONIC_SIX_USD): number {
  return round4(baseUsd - LIPSYNC_RESERVATION_USD + sonicUsd);
}

export function explainProviderCostGap(): { quoteUsd: number; ledgerUsd: number; explainedUsd: number; unresolvedUsd: number } {
  const explained = round4(Object.values(LEDGER_DELTA_USD).reduce((sum, value) => sum + value, 0));
  const gap = round4(LEDGER_ESTIMATED_PROVIDER_USD - CODE_QUOTE_PROVIDER_USD);
  return {
    quoteUsd: CODE_QUOTE_PROVIDER_USD,
    ledgerUsd: LEDGER_ESTIMATED_PROVIDER_USD,
    explainedUsd: explained,
    unresolvedUsd: round4(gap - explained),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
