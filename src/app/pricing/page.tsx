import type { Metadata } from "next";
import { PricingPageClient } from "@/components/billing/pricing-page-client";
import { STUDIO_HC_PACK_CATALOG } from "@/lib/studio-hc-pack-catalog";
import { STUDIO_NL_TARGET_CATALOG } from "@/lib/studio-nl-b2c-catalog";
import { subscriptionYearlyPriceEur } from "@/lib/studio-subscription-prices";
import { OFFICIAL_PLAN_STORAGE_GB } from "@/lib/studio-subscription-storage";

export const metadata: Metadata = {
  title: "Prijzen | HomeCheff Studio",
  description:
    "HomeCheff Studio prijzen: Creator €15, Pro €29 en Studio €79 per maand, plus losse HC-pakketten. Nieuwe productietarieven zijn nog niet geactiveerd.",
  alternates: { canonical: "/pricing" },
};

const PLANS = [
  ["Creator", STUDIO_NL_TARGET_CATALOG.creator, OFFICIAL_PLAN_STORAGE_GB.creator],
  ["Pro", STUDIO_NL_TARGET_CATALOG.pro, OFFICIAL_PLAN_STORAGE_GB.pro],
  ["Studio", STUDIO_NL_TARGET_CATALOG.studio, OFFICIAL_PLAN_STORAGE_GB.studio],
] as const;

export default function PricingPage() {
  return (
    <>
      <section className="mx-auto w-full max-w-4xl px-6 pt-10" data-testid="public-price-facts">
        <h2 className="text-xl font-bold text-zinc-900">Prijzen die nu op deze pagina staan</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          Dit blok staat in de pagina zelf, ook voordat de catalogus opnieuw wordt geladen.
          De getoonde HC-aantallen zijn de publieke catalogus. Automatische maandelijkse bijschrijving
          is niet bevestigd zolang de serverconfiguratie monthlyCredits op 0 houdt.
          Nieuwe presetprijzen uit de kostenanalyse zijn niet geactiveerd.
        </p>
        <ul className="mt-4 space-y-2 text-sm text-zinc-800">
          {PLANS.map(([label, plan, storage]) => (
            <li key={plan.planKey}>
              <strong>{label}</strong>: €{plan.grossConsumerPriceEur} per maand, €
              {subscriptionYearlyPriceEur(plan.grossConsumerPriceEur)} per jaar, catalogus{" "}
              {plan.monthlyHcGrant.toLocaleString("nl-NL")} HC per maand, {storage} GB opslag.
            </li>
          ))}
          <li>
            <strong>Gratis</strong>: lokale bewerkingen van bestaand materiaal, zonder nieuwe betaalde generatie. Opslag {OFFICIAL_PLAN_STORAGE_GB.free} GB.
          </li>
          {STUDIO_HC_PACK_CATALOG.map((pack) => (
            <li key={pack.id}>
              HC-pakket: {pack.hcGrant.toLocaleString("nl-NL")} HC voor €{pack.priceEur.toFixed(2)}.
            </li>
          ))}
        </ul>
      </section>
      <PricingPageClient />
    </>
  );
}
