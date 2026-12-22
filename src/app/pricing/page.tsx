import type { Metadata } from "next";
import Link from "next/link";
import { PricingPageClient } from "@/components/billing/pricing-page-client";
import { publicMonthlyHcCopy, studioHcPacks, studioPlanEntitlements, STUDIO_INCLUDED_LOCAL_FEATURES, STUDIO_PAID_AI_FEATURES } from "@/lib/studio-plan-entitlements";

export const metadata: Metadata = {
  title: { absolute: "Prijzen | HomeCheff Studio" },
  description:
    "HomeCheff Studio prijzen: Creator €15, Pro €29 en Studio €79 per maand, plus losse HC-pakketten. Maandelijkse HC uit de catalogus wordt nog niet automatisch bijgeschreven.",
  alternates: {
    canonical: "/pricing",
    languages: { "x-default": "/pricing", nl: "/pricing", "nl-NL": "/pricing", en: "/pricing" },
  },
};

export default function PricingPage() {
  const plans = studioPlanEntitlements();
  return (
    <>
      <section className="bg-zinc-50 text-zinc-800" data-testid="public-price-facts">
        <div className="mx-auto w-full max-w-4xl px-6 pt-10 pb-8">
        <h1 className="text-3xl font-bold text-zinc-900">Prijzen van HomeCheff Studio</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          Abonnementen geven nu opslag en planvoordelen.
          De catalogus noemt maandelijkse HC. Automatische bijschrijving is nog niet actief.
          Nieuwe abonnementen blijven dicht zolang de live Stripe-prijs niet gelijk is aan deze catalogus.
          Nieuwe presetprijzen uit de kostenanalyse zijn niet geactiveerd.
        </p>
        <ul className="mt-4 space-y-2 text-sm text-zinc-800">
          {plans.map((plan) => (
            <li key={plan.id}>
              <strong>{plan.id === "free" ? "Gratis" : plan.id === "creator" ? "Creator" : plan.id === "pro" ? "Pro" : "Studio"}</strong>
              {plan.id === "free"
                ? `: lokale bewerkingen van bestaand materiaal. Opslag ${plan.storageGb} GB.`
                : `: €${plan.monthlyPriceEur} per maand, €${plan.yearlyPriceEur} per jaar, ${plan.storageGb} GB opslag. ${publicMonthlyHcCopy(plan, "nl")}`}
            </li>
          ))}
          {studioHcPacks().map((pack) => (
            <li key={pack.id}>
              HC-pakket: {pack.hcGrant.toLocaleString("nl-NL")} HC voor €{pack.priceEur.toFixed(2)}.
            </li>
          ))}
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-zinc-900">Wat is inbegrepen en wat kost HC?</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-800">
          {STUDIO_INCLUDED_LOCAL_FEATURES.map((item) => (
            <li key={item.id}>{item.nl} — {item.availability === "free" ? "gratis of lokaal" : "binnen een gebruikslimiet"}</li>
          ))}
          {STUDIO_PAID_AI_FEATURES.map((item) => (
            <li key={item.id}>{item.nl} — {item.availability === "unavailable" ? "nog niet beschikbaar" : "kost HC"}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          <Link href="/abonnementen" className="underline">Volledige uitleg per abonnement</Link>
          {" · "}
          <Link href="/faq" className="underline">Veelgestelde vragen</Link>
        </p>
        </div>
      </section>
      <PricingPageClient />
    </>
  );
}
