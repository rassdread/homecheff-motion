/** True when the legacy Studio wallet can pay the original Studio credit price. */
export function legacyStudioBalanceCoversOriginalPrice(
  legacyAvailable: number,
  studioCreditCost: number,
): boolean {
  const available = Math.floor(legacyAvailable);
  const cost = Math.floor(studioCreditCost);
  return cost > 0 && available >= cost;
}
