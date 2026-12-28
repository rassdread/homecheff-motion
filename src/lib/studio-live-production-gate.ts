/**
 * Who may start a live customer production, and whether HC is charged.
 * A missing catalog price never becomes a free regular customer production.
 */

import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { fase573fPaidTestAllowed } from "@/lib/studio-fase573f-paid-test";
import { fase575PaidTestAllowed } from "@/lib/studio-fase575-test-access";
import { isolatedCertificationAllowed, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";

export type LiveProductionGate =
  | { allowed: true; mode: "owner"; chargeHc: false; reason: string }
  | { allowed: true; mode: "customer"; chargeHc: true; reason: string }
  | { allowed: false; mode: "blocked"; chargeHc: false; code: string; reason: string };

export function liveProductionGate(input: {
  email?: string | null;
  role?: string | null;
  confirmed: boolean;
  catalogPriced: boolean;
  certification?: boolean;
}): LiveProductionGate {
  if (!input.confirmed) {
    return { allowed: false, mode: "blocked", chargeHc: false, code: "CONFIRMATION_REQUIRED", reason: "Bevestig eerst het voorstel. Er is niets besteld." };
  }
  if (isHomeCheffOwnerEmail(input.email)) {
    return { allowed: true, mode: "owner", chargeHc: false, reason: "HomeCheff-eigen productie registreert providerkosten en schrijft geen klant-HC af." };
  }
  if (input.role === "admin") {
    return { allowed: false, mode: "blocked", chargeHc: false, code: "CUSTOMER_ROLE_REQUIRED", reason: "Deze productieroute is voor een klantaccount of een bevoegde HomeCheff-eigenaar." };
  }
  if (input.certification) {
    return { allowed: true, mode: "owner", chargeHc: false, reason: "Geïsoleerde certificatie registreert providerkosten en schrijft geen klant-HC af." };
  }
  if (fase573fPaidTestAllowed(input.email)) {
    return { allowed: true, mode: "owner", chargeHc: false, reason: "Afgeschermde 5.73F-test registreert de klantquote en providerkosten en schrijft geen HC af." };
  }
  if (fase575PaidTestAllowed(input.email)) {
    return { allowed: true, mode: "owner", chargeHc: false, reason: "Afgeschermde 5.75-test registreert de klantquote en providerkosten en schrijft geen HC af." };
  }
  if (isolatedCertificationAllowed(input.email) && !isolatedCertificationPaidAllowed(input.email)) {
    return { allowed: false, mode: "blocked", chargeHc: false, code: "CERT_APPROVAL_REQUIRED", reason: "De geïsoleerde certificatie wacht op eigenaarsgoedkeuring. Er is niets besteld en de centrale wallet blijft onaangeroerd." };
  }
  if (isolatedCertificationPaidAllowed(input.email)) {
    if (!input.catalogPriced) {
      return { allowed: false, mode: "blocked", chargeHc: false, code: "PRICE_REQUIRED", reason: "Een noodzakelijk onderdeel heeft nog geen klantprijs. De productie is niet gratis gestart." };
    }
    return { allowed: true, mode: "customer", chargeHc: true, reason: "Geïsoleerde certificatie schrijft alleen de testwallet af. De centrale wallet blijft onaangeroerd." };
  }
  if (!input.catalogPriced) {
    return { allowed: false, mode: "blocked", chargeHc: false, code: "PRICE_REQUIRED", reason: "Een noodzakelijk onderdeel heeft nog geen klantprijs. De productie is niet gratis gestart." };
  }
  return { allowed: true, mode: "customer", chargeHc: true, reason: "De bevestigde onderdelen worden tegen de catalogusprijs uitgevoerd." };
}

export function spokenTextForbidden(text: string): boolean {
  return /\b(wietplant|cannabis)\b/i.test(text);
}
