import type { Metadata } from "next";
import Link from "next/link";
import { StudioCookiePreferences } from "@/components/layout/studio-cookie-preferences";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { PublicReadablePage } from "@/components/seo/public-readable-page";
import { studioMetaDeliveryConfig } from "@/server/acquisition/studio-meta";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "Cookies",
    description: "Noodzakelijke sessiecookies en optionele attributie op HomeCheff Studio.",
    path: "/cookies",
    locale: "nl",
  }),
  robots: { index: true, follow: true },
};

export default function StudioCookiesPage() {
  const events = studioMetaDeliveryConfig()?.events;
  return (
    <PublicReadablePage>
      <h1 className="text-3xl font-semibold text-zinc-900">Cookies — HomeCheff Studio</h1>
      <section className="mt-8 space-y-3 text-sm leading-relaxed">
        <h2 className="text-xl font-semibold">Noodzakelijk</h2>
        <p>Sessie- en beveiligingscookies zijn nodig om in te loggen en Studio te gebruiken. Die cookies vragen geen marketingtoestemming.</p>
        <h2 className="text-xl font-semibold pt-4">Optioneel</h2>
        <p>Campagne- en affiliatiecookies worden alleen gezet nadat je optionele cookies toestaat. Je kunt die keuze later intrekken.</p>
        <StudioCookiePreferences
          metaAvailable={Boolean(events?.has("PageView") || events?.has("ViewContent") || events?.has("InitiateCheckout"))}
          accountGrantAvailable={Boolean(events?.has("StudioProductionStarted") || events?.has("Purchase"))}
        />
        <h2 className="text-xl font-semibold pt-4">Betalen</h2>
        <p>Stripe kan cookies zetten tijdens Checkout of het klantportaal.</p>
      </section>
      <nav className="mt-12 flex flex-wrap gap-4 border-t border-zinc-200 pt-6 text-sm">
        <Link href="/privacy" className="underline">Privacy</Link>
        <Link href="/terms" className="underline">Voorwaarden</Link>
      </nav>
    </PublicReadablePage>
  );
}
