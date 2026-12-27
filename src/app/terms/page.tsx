import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { PublicReadablePage } from "@/components/seo/public-readable-page";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "Voorwaarden",
    description: "Studio gebruikt de abonnements- en HC-voorwaarden van het HomeCheff-ecosysteem.",
    path: "/terms",
    locale: "nl",
  }),
  robots: { index: true, follow: true },
};

export default function StudioTermsPage() {
  return (
    <PublicReadablePage>
      <h1 className="text-3xl font-semibold text-zinc-900">Voorwaarden — HomeCheff Studio</h1>
      <p className="mt-4 text-sm leading-relaxed">
        HomeCheff Studio is onderdeel van het HomeCheff-ecosysteem van Arrias Beheer B.V.
        AI-gebruik staat in de{" "}
        <Link href="/ai-disclosure" className="underline">AI-toelichting</Link>.
        Commerciële publicatie van gegenereerde stemmen en muziek hangt af van de rechten van de gekozen providers en tracks.
      </p>
      <p className="mt-4 text-sm leading-relaxed">
        Betaalde abonnementen vallen onder de ecosysteemvoorwaarden:
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-sm">
        <li><a className="underline" href="https://growth.homecheff.eu/legal/terms">Abonnementsvoorwaarden (Growth & Studio)</a></li>
        <li><a className="underline" href="https://growth.homecheff.eu/legal/credits-terms">HC-voorwaarden</a></li>
        <li><a className="underline" href="https://homecheff.eu/terms">Marktplaats- en ecosysteemvoorwaarden</a></li>
      </ul>
      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">AI en rechten</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
          <li>Je moet rechten hebben op alles wat je uploadt, inclusief beeld, muziek, logo’s en personen.</li>
          <li>HomeCheff krijgt alleen de rechten die nodig zijn om Studio te laten werken. Je originelen blijven van jou.</li>
          <li>AI-resultaten kunnen afwijken van de opdracht. Herstelpogingen kunnen nodig zijn. Perfecte resultaten worden niet gegarandeerd.</li>
          <li>HomeCheff garandeert niet dat ieder resultaat automatisch vrij is van rechten van derden. Controleer vóór publicatie.</li>
          <li>Een bevestigd kostenmaximum stopt extra betaalde pogingen. Dat beperkt je wettelijke consumentenrechten niet.</li>
          <li>Illegaal, inbreukmakend of misbruikend gebruik is niet toegestaan.</li>
        </ul>
      </section>
      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">Prijzen, herstel en annulering</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
          <li>De prijzenpagina toont Creator €15, Pro €29 en Studio €79 per maand, inclusief btw. Die plannen bevatten 900, 1.800 en 5.000 HC per maand in de centrale wallet. Maandcheckout is beschikbaar. Jaarabonnementen blijven voorlopig uitgeschakeld.</li>
          <li>Een prijsindicatie is geen eindfactuur. De exacte prijs geldt per bevestigde handeling.</li>
          <li>Standaard start Studio geen onverwachte betaalde hergeneratie. Automatisch herstel blijft binnen een vooraf gekozen maximum.</li>
          <li>Mislukte generaties worden doorgaans teruggeboekt wanneer Studio de taak als mislukt markeert. Werk dat al is gestart kan credits gebruiken.</li>
          <li>Een interne technische fout van Studio wordt niet dubbel aan de klant doorberekend.</li>
          <li>Free Music is, wanneer ingeschakeld, een CC0-catalogus voor gebruik in Studio. HomeCheff bezit die muziek niet en belooft geen Content ID-immuniteit.</li>
        </ul>
      </section>
      <nav className="mt-12 flex flex-wrap gap-4 border-t border-zinc-200 pt-6 text-sm">
        <Link href="/privacy" className="underline">Privacy</Link>
        <Link href="/cookies" className="underline">Cookies</Link>
        <Link href="/abonnementen" className="underline">Abonnementen</Link>
      </nav>
    </PublicReadablePage>
  );
}
