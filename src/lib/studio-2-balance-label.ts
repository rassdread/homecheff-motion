/** Shows a known zero apart from a balance the server could not read. */

export function studioBalanceLabel(input: {
  availableHc: number | null;
  centralAvailable: boolean;
  locale: "nl" | "en";
}): string {
  if (typeof input.availableHc !== "number") {
    return input.locale === "en" ? "Balance unavailable" : "Saldo niet beschikbaar";
  }
  if (!input.centralAvailable) {
    return input.locale === "en" ? `${input.availableHc} HC, local` : `${input.availableHc} HC, lokaal`;
  }
  return `${input.availableHc} HC`;
}
