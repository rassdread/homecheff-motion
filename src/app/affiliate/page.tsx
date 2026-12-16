/**
 * Compact Studio entry into the canonical HomeCheff affiliate proposition.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StudioSiteFooter } from "@/components/layout/studio-site-footer";
import { signedInLegacyCustomerEntry } from "@/lib/studio-2-access";
import { getAuthenticatedUser } from "@/server/auth/session";

const CANONICAL = "https://homecheff.eu/affiliate?product=studio#commissies";

export const metadata: Metadata = {
  title: "Verdien met Studio | HomeCheff",
  description:
    "Studio hoort bij het HomeCheff-affiliateprogramma. Bekijk de commissies op homecheff.eu. Geen gegarandeerd inkomen.",
  openGraph: {
    title: "Verdien met Studio",
    description:
      "Hetzelfde HomeCheff-affiliateprogramma, met Studio-commissies. Geen gegarandeerd inkomen.",
    type: "website",
    locale: "nl_NL",
    url: CANONICAL,
    siteName: "HomeCheff Studio",
  },
  alternates: { canonical: "https://homecheff.eu/affiliate?product=studio" },
  robots: { index: false, follow: true },
};

export default async function StudioAffiliatePage() {
  const user = await getAuthenticatedUser();
  const entry = user ? signedInLegacyCustomerEntry("/affiliate", new URLSearchParams()) : null;
  if (entry) redirect(entry);
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
          HomeCheff Affiliate
        </p>
        <h1 className="mt-3 text-center text-3xl font-semibold tracking-tight">Verdien met Studio</h1>
        <p className="mx-auto mt-4 max-w-xl text-center text-base leading-relaxed text-zinc-700">
          Studio hoort bij hetzelfde HomeCheff-affiliateprogramma. Je verdient mee wanneer een klant
          die jij aanbrengt kwalificerend gebruikmaakt van HomeCheff. Geen gegarandeerd inkomen.
        </p>
        <p className="mt-6 text-center">
          <a
            href={CANONICAL}
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-zinc-900 px-5 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            Bekijk de Studio-commissies
          </a>
        </p>
        <p className="mt-6 text-center text-sm">
          <a
            href="https://homecheff.eu/affiliate/dashboard"
            className="font-semibold text-zinc-800 underline-offset-2 hover:underline"
          >
            Affiliate dashboard
          </a>
        </p>
      </main>
      <StudioSiteFooter />
    </div>
  );
}
