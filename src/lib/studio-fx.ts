/** ECB euro reference rate of 21 December 2026: 1 EUR = 1.0707 USD. */
export const ECB_FX_DATE = "2026-12-21";
export const ECB_USD_PER_EUR = 1.0707;
export const ECB_EUR_PER_USD = 1 / ECB_USD_PER_EUR;

export function usdToEur(usd: number): number {
  return usd * ECB_EUR_PER_USD;
}
