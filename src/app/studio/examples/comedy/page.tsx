import type { Metadata } from "next";
import Link from "next/link";
import { TryConceptButton } from "@/components/studio-2/try-concept";
import { MULTI_CHARACTER_PROMO } from "@/lib/studio-film-concept";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Comedyvoorbeeld",
  description:
    "Openbaar comedyconcept van HomeCheff Studio. De voorbeeldfilm zelf is nog niet vrijgegeven.",
  path: "/studio/examples/comedy",
  locale: "nl",
});

export default function ComedyExamplePage() {
  const concept = MULTI_CHARACTER_PROMO;
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, display: "grid", gap: 16 }}>
      <p><Link href="/studio/examples">Voorbeelden</Link></p>
      <h1>{concept.titleNl}</h1>
      <p>{concept.summaryNl}</p>
      <p>De voorbeeldfilm zelf is nog niet openbaar. De opnamen en personages van de eigen productie blijven privé.</p>
      <p>{concept.materialsNl}</p>
      <p>{concept.priceNl}</p>
      <div style={{ display: "flex", gap: 12 }}>
        <TryConceptButton conceptId={concept.id} label="Zelf proberen" />
        <TryConceptButton conceptId={concept.id} label="Maak mijn eigen versie" />
      </div>
    </main>
  );
}
