import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { PublicReadablePage } from "@/components/seo/public-readable-page";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "Privacy",
    description: "Hoe HomeCheff Studio account-, project-, media- en factuurgegevens verwerkt.",
    path: "/privacy",
    locale: "nl",
  }),
  robots: { index: true, follow: true },
};

export default function StudioPrivacyPage() {
  return (
    <PublicReadablePage>
      <h1 className="text-3xl font-semibold text-zinc-900">Privacy — HomeCheff Studio</h1>
      <p className="mt-4 text-sm leading-relaxed text-zinc-600">
        HomeCheff Studio is de CREATE-laag van het HomeCheff-ecosysteem, uitgevoerd onder het merk HomeCheff door{" "}
        <strong>Arrias Beheer B.V.</strong> Ecosysteemprivacy:{" "}
        <a className="underline" href="https://homecheff.eu/privacy">homecheff.eu/privacy</a>.
      </p>
      <section className="mt-8 space-y-3 text-sm leading-relaxed">
        <h2 className="text-xl font-semibold">Welke gegevens</h2>
        <p>Accountgegevens, projecten, uploads, productieversies, stemmen, muziek, personages en factuurgegevens die nodig zijn om Studio te leveren.</p>
        <h2 className="text-xl font-semibold pt-4">Externe verwerking</h2>
        <p>Als je een betaalde generatie start, kan materiaal naar AI- of mediaproviders gaan die voor die handeling nodig zijn. Lokale bewerkingen van bestaand materiaal starten geen nieuwe providergeneratie.</p>
        <h2 className="text-xl font-semibold pt-4">Bewaren en verwijderen</h2>
        <p>Projecten blijven beschikbaar volgens je opslaglimiet. Verwijderverzoeken lopen via support. Sommige eerdere productbestanden hebben nog een openbare opslaglink. Nieuwe privémedia horen achter een geautoriseerde route. Een robots.txt-regel is geen toegangsbeveiliging.</p>
        <h2 className="text-xl font-semibold pt-4">Jouw rechten</h2>
        <p>Je kunt inzage, correctie of verwijdering vragen via support@homecheff.eu, voor zover de wet dat toelaat. Wettelijke bewaarplichten kunnen langer gelden voor facturen.</p>
      </section>
      <nav className="mt-12 flex flex-wrap gap-4 border-t border-zinc-200 pt-6 text-sm">
        <Link href="/terms" className="underline">Voorwaarden</Link>
        <Link href="/cookies" className="underline">Cookies</Link>
        <Link href="/ai-disclosure" className="underline">AI-toelichting</Link>
      </nav>
    </PublicReadablePage>
  );
}
