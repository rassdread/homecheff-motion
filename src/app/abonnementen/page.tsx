import type { Metadata } from "next";
import Link from "next/link";
import { studioPlanEntitlements } from "@/lib/studio-plan-entitlements";
import { formatPriceEur } from "@/lib/format-price-eur";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { isCentralStudioPaidCheckoutEnabled } from "@/lib/studio-central-billing-flags";
import { isNewStudioSubscriptionCheckoutEnabled } from "@/lib/studio-subscription-checkout-guard";
import { PublicReadablePage } from "@/components/seo/public-readable-page";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export async function generateMetadata({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const locale = await resolveStudioRequestLocale();
  const { lang } = await searchParams;
  return buildPageMetadata({
    title: locale === "nl" ? "Wat zit er in een Studio-abonnement?" : "What is included in a Studio subscription?",
    description: locale === "nl"
      ? "Vergelijk opslag en maandelijkse HC. Bekijk wanneer je geen abonnement nodig hebt en wat nieuwe AI-generatie kost."
      : "Compare storage and monthly HC. See when you can work without a subscription and when new AI generation uses credits.",
    path: "/abonnementen",
    locale,
    requestedLang: typeof lang === "string" ? lang : null,
  });
}

export default async function SubscriptionsPage() {
  const locale = await resolveStudioRequestLocale();
  const nl = locale === "nl";
  const monthlyAvailable = isCentralStudioPaidCheckoutEnabled() && isNewStudioSubscriptionCheckoutEnabled();
  return (
    <PublicReadablePage className="mx-auto max-w-5xl px-6 py-12 text-zinc-800">
      <h1 className="text-3xl font-semibold text-zinc-900">{nl ? "Wat zit er in een Studio-abonnement?" : "What is included in a Studio subscription?"}</h1>
      <p className="mt-3 text-sm leading-relaxed text-zinc-600">
        {nl
          ? "Je hebt geen abonnement nodig om Studio te gebruiken. Voor nieuwe AI-generaties betaal je met HC. Een optioneel abonnement geeft extra opslag, planvoordelen en maandelijks HC in je HomeCheff-wallet."
          : "You can use Studio without a subscription. New AI generation uses HC. An optional subscription adds storage, plan benefits and monthly HC in your HomeCheff wallet."}
      </p>
      <h2 className="mt-8 text-xl font-semibold">{nl ? "Opslag en maandelijkse HC" : "Storage and monthly HC"}</h2>
      {!monthlyAvailable && <p className="mt-2 text-sm">{nl ? "Nieuwe maandabonnementen zijn momenteel niet beschikbaar." : "New monthly subscriptions are currently unavailable."}</p>}
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {studioPlanEntitlements().filter((plan) => plan.id === "free" || monthlyAvailable).map((plan) => (
          <li key={plan.id} className="rounded-xl border border-zinc-200 p-4 text-sm">
            <h3 className="font-semibold capitalize">{plan.id === "free" && nl ? "Gratis" : plan.id}</h3>
            <p>{formatPriceEur(plan.monthlyPriceEur, locale)} / {nl ? "maand" : "month"}</p>
            <p>{plan.storageGb} GB {nl ? "opslag" : "storage"} · {plan.catalogMonthlyHc.toLocaleString(locale)} HC / {nl ? "maand" : "month"}</p>
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-xl font-semibold">{nl ? "Werk verder aan een bestaande video" : "Keep working on an existing video"}</h2>
      <p className="mt-3 text-sm leading-relaxed text-zinc-600">
        {nl
          ? "Verander de ondertiteling of het muziekvolume voor 0 HC op een ondersteunde videoversie. Je bewaart het origineel. Nieuwe AI-beelden, animatie of stemmen kosten HC. Bij oudere exports zijn de losse onderdelen niet altijd beschikbaar."
          : "Change subtitles or music volume on a supported video version for 0 HC and keep the original. New AI images, motion or voices use HC. Older exports may not contain separate editable layers."}
      </p>
      <p className="mt-6 flex flex-wrap gap-4 text-sm">
        <Link href={`/pricing?lang=${locale}`} className="underline">{nl ? "Bekijk HC-pakketten en tarieven" : "See HC packs and rates"}</Link>
        <Link href={`/studio?lang=${locale}`} className="underline">Open Studio</Link>
      </p>
    </PublicReadablePage>
  );
}
