import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { PublicReadablePage } from "@/components/seo/public-readable-page";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "AI-toelichting",
    description: "Hoe HomeCheff Studio AI gebruikt voor beeld, video, stem en muziek.",
    path: "/ai-disclosure",
    locale: "nl",
  }),
  robots: { index: true, follow: true },
};

export default function StudioAiDisclosurePage() {
  return (
    <PublicReadablePage>
      <h1 className="text-3xl font-semibold text-zinc-900">AI-toelichting — HomeCheff Studio</h1>
      <p className="mt-4 text-sm leading-relaxed text-zinc-600">
        HomeCheff Studio wordt uitgevoerd door <strong>Arrias Beheer B.V.</strong>
        Studio kan AI gebruiken voor beeld, beweging, stem, muziek en ondertiteling. Een afgerond bestand is niet automatisch goedgekeurd.
      </p>
      <ul className="mt-6 list-disc space-y-2 pl-5 text-sm leading-relaxed">
        <li>Gegenereerd beeld, stem en muziek kunnen fouten bevatten.</li>
        <li>Upload alleen gezichten, stemmen en muziek waarvoor je rechten hebt.</li>
        <li>De gratis Basisassistent legt templates, uploads en prijsindicaties uit zonder betaalde modelaanroep.</li>
        <li>De betaalde AI-Studioassistent blijft uit tot een apart chatbudget is goedgekeurd.</li>
        <li>Automatische controles kunnen fouten vinden en ook missen. Een onzekere controle is geen automatische goedkeuring.</li>
        <li>Standaard beoordeel je nieuwe betaalde pogingen zelf. Extra betaald werk blijft binnen een bevestigd maximum.</li>
        <li>Een prijsindicatie kan wijzigen als je scènes, stem, animatie of muziek toevoegt.</li>
        <li>Bestaande tekst, ondertiteling, volume of volgorde wijzigen start geen nieuwe betaalde generatie.</li>
        <li>Publicatie blijft jouw verantwoordelijkheid, inclusief eventuele AI-vermeldingen die de wet of een platform vraagt.</li>
      </ul>
      <nav className="mt-12 flex flex-wrap gap-4 border-t border-zinc-200 pt-6 text-sm">
        <Link href="/privacy" className="underline">Privacy</Link>
        <Link href="/terms" className="underline">Voorwaarden</Link>
        <Link href="/help" className="underline">Help</Link>
      </nav>
    </PublicReadablePage>
  );
}
