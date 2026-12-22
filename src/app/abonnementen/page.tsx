import type { Metadata } from "next";
import Link from "next/link";
import { publicMonthlyHcCopy, studioPlanEntitlements, STUDIO_INCLUDED_LOCAL_FEATURES, STUDIO_PAID_AI_FEATURES } from "@/lib/studio-plan-entitlements";
import { quoteProduction } from "@/lib/studio-commercial-quote";
import { PublicReadablePage } from "@/components/seo/public-readable-page";

export const metadata: Metadata = {
  title: { absolute: "Abonnementen | HomeCheff Studio" },
  description: "Wat HomeCheff Studio gratis doet, wat in een abonnement zit en welke AI-handelingen HC kosten.",
  alternates: {
    canonical: "/abonnementen",
    languages: { "x-default": "/abonnementen", nl: "/abonnementen", "nl-NL": "/abonnementen", en: "/abonnementen" },
  },
};

const EXAMPLES = [
  {
    title: "Vijf eigen productfoto's",
    body: "Je kunt foto's uploaden, tekst zetten, volgorde kiezen en een eenvoudige video lokaal monteren. Dat start geen nieuwe betaalde generatie. Opslag valt onder je planlimiet.",
  },
  {
    title: "Video met muziek en teksten",
    body: "Eigen of bibliotheekmuziek en tekst op bestaand beeld blijven lokale bewerkingen. Nieuwe AI-muziek kost HC.",
  },
  {
    title: "Productvideo met AI-beweging",
    body: "Nieuwe animatie gebruikt HC. De prijs hangt af van het aantal scènes en eventuele herstelpogingen.",
  },
  {
    title: "Commercial met voice-over",
    body: "Een nieuwe externe stem en eventuele lipsync kosten HC. Een bestaande opname opnieuw monteren niet.",
  },
  {
    title: "Eén bestaande scène aanpassen",
    body: "Tekst, ondertitel, volume of volgorde wijzigen start geen nieuwe providergeneratie. Een nieuwe AI-poging wel.",
  },
  {
    title: "Als de AI een fout maakt",
    body: "Standaard controleer je zelf. Betaald herstel gebeurt alleen binnen een gekozen maximum en, bij de standaardinstelling, na jouw akkoord. Een interne technische fout wordt niet dubbel aan de klant doorberekend.",
  },
];

export default function SubscriptionsPage() {
  const plans = studioPlanEntitlements();
  const photoQuote = quoteProduction({
    id: "example-photo",
    name: "Foto met tekst",
    category: "business",
    audience: "Ondernemers",
    uploads: 5,
    generatedImages: 0,
    reusedImages: 5,
    scenes: 1,
    durationSeconds: 15,
    animationScenes: 0,
    lipsyncShots: 0,
    voiceCharacters: 0,
    music: "library",
    sfx: false,
  });
  return (
    <PublicReadablePage className="mx-auto max-w-5xl px-6 py-12 text-zinc-800">
      <h1 className="text-3xl font-semibold text-zinc-900">Abonnementen en rechten</h1>
      <p className="mt-3 text-sm leading-relaxed text-zinc-600">
        HomeCheff Studio is de CREATE-laag van HomeCheff. Gratis werk gebruikt bestaand materiaal.
        Nieuwe AI-generatie gebruikt HC. Maandelijkse catalogus-HC wordt nog niet automatisch bijgeschreven.
      </p>
      <div className="mt-8 overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-4">Onderdeel</th>
              {plans.map((plan) => (
                <th key={plan.id} className="py-2 pr-4 capitalize">{plan.id}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <td className="py-2 pr-4">Prijs</td>
              {plans.map((plan) => (
                <td key={plan.id} className="py-2 pr-4">{plan.monthlyPriceEur === 0 ? "€0" : `€${plan.monthlyPriceEur} / maand`}</td>
              ))}
            </tr>
            <tr className="border-b">
              <td className="py-2 pr-4">Opslag</td>
              {plans.map((plan) => (
                <td key={plan.id} className="py-2 pr-4">{plan.storageGb} GB</td>
              ))}
            </tr>
            <tr className="border-b">
              <td className="py-2 pr-4">Maandelijkse HC</td>
              {plans.map((plan) => (
                <td key={plan.id} className="py-2 pr-4">{publicMonthlyHcCopy(plan, "nl")}</td>
              ))}
            </tr>
            <tr className="border-b">
              <td className="py-2 pr-4">Lokale bewerkingen</td>
              {plans.map((plan) => (
                <td key={plan.id} className="py-2 pr-4">Inbegrepen binnen opslag en fair-use</td>
              ))}
            </tr>
            <tr className="border-b">
              <td className="py-2 pr-4">Nieuwe AI-generatie</td>
              {plans.map((plan) => (
                <td key={plan.id} className="py-2 pr-4">HC uit pakket of saldo</td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-4">Betaalde AI-chat</td>
              {plans.map((plan) => (
                <td key={plan.id} className="py-2 pr-4">Nog niet beschikbaar</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <h2 className="mt-10 text-xl font-semibold">Gratis of lokaal</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        {STUDIO_INCLUDED_LOCAL_FEATURES.map((item) => <li key={item.id}>{item.nl}</li>)}
      </ul>
      <h2 className="mt-8 text-xl font-semibold">Betaalde AI-handelingen</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        {STUDIO_PAID_AI_FEATURES.map((item) => <li key={item.id}>{item.nl}</li>)}
      </ul>
      <h2 className="mt-8 text-xl font-semibold">Praktijkvoorbeelden</h2>
      <div className="mt-4 space-y-4">
        {EXAMPLES.map((item) => (
          <section key={item.title}>
            <h3 className="font-semibold">{item.title}</h3>
            <p className="mt-1 text-sm leading-relaxed">{item.body}</p>
          </section>
        ))}
      </div>
      <p className="mt-6 text-sm text-zinc-600">
        Indicatie voor een lokale fotovideo zonder nieuwe AI: {photoQuote.advisedHc} HC in het niet-actieve prijsvoorstel.
        Live tarieven blijven de bestaande catalogus tot financiële goedkeuring.
      </p>
      <p className="mt-6 text-sm">
        <Link href="/pricing" className="underline">Naar prijzen</Link>
        {" · "}
        <Link href="/studio/app" className="underline">Open Studio</Link>
      </p>
    </PublicReadablePage>
  );
}
