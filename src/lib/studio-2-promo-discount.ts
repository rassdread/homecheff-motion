/**
 * Optional studio-credit discount. Prepared, not activated.
 * Removing the credit later costs the discount that was actually given.
 * A later version does not get the same discount twice.
 */

export const PROMO_DISCOUNT_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40] as const;

export type PromoQuote = {
  activated: false;
  originalHc: number;
  percent: number;
  discountHc: number;
  finalHc: number;
  creditText: "Gemaakt met HomeCheff Studio";
  contributionAfterProvider: number | null;
};

export function quoteStudioPromo(input: {
  originalHc: number;
  percent: number;
  providerHc: number | null;
}): PromoQuote {
  const percent = Math.max(0, Math.min(40, input.percent));
  const discountHc = Math.round(input.originalHc * percent / 100);
  const finalHc = input.originalHc - discountHc;
  const contributionAfterProvider = input.providerHc == null || finalHc <= 0
    ? null
    : (finalHc - input.providerHc) / finalHc;
  return {
    activated: false,
    originalHc: input.originalHc,
    percent,
    discountHc,
    finalHc,
    creditText: "Gemaakt met HomeCheff Studio",
    contributionAfterProvider,
  };
}

export function removeCreditLater(input: { discountHcEnjoyed: number }): { chargeHc: number; doubleDiscount: false } {
  return { chargeHc: Math.max(0, input.discountHcEnjoyed), doubleDiscount: false };
}

export function followUpDiscount(input: { alreadyDiscounted: boolean; percent: number }): number {
  return input.alreadyDiscounted ? 0 : input.percent;
}

/** Highest prepared step that still leaves the requested contribution on known provider cost. */
export function highestDiscountForContribution(input: {
  listMultiple: number;
  minimumContribution: number;
}): number | null {
  let best: number | null = null;
  for (const step of PROMO_DISCOUNT_STEPS) {
    const priceMultiple = input.listMultiple * (1 - step / 100);
    if (priceMultiple <= 0) continue;
    const contribution = 1 - 1 / priceMultiple;
    if (contribution + 1e-9 >= input.minimumContribution) best = step;
  }
  return best;
}
