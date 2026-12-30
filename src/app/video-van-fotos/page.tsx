import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Video maken van foto’s",
  description: "Maak een video van eigen foto’s met tekst en muziek. Nieuwe AI-beweging is optioneel en kost HC.",
  path: "/video-van-fotos",
  locale: "nl",
});

export default function VideoVanFotosPage() {
  return (
    <StudioTopicLanding
      title="Video maken van foto’s"
      intro="Van productfoto naar video: combineer je eigen beelden met tekst en muziek. Dat kan zonder nieuwe AI-generatie. Wil je dat je productfoto zelf beweegt? Dan gebruik je een aparte AI-stap die HC kost."
      example="Vijf productfoto’s, een prijsregel en bibliotheekmuziek. Geen nieuwe personages, geen lipsync."
      input="Minimaal één eigen foto. Voor een productvideo zijn meerdere foto’s, een bedrijfsnaam en optioneel een logo gebruikelijk."
      steps={["Open de producttemplate.", "Upload de foto’s.", "Pas tekst en volgorde aan.", "Download of ga verder in de chat als je AI-beweging wilt."]}
      limits="Gratis of lokale montage blijft binnen opslag en fair-use. Onbeperkte exports zonder limiet worden niet beloofd."
      cost="De lokale montage van bestaand materiaal kost geen generatiecredits. Als je nieuwe AI-beweging kiest, zie je het bedrag in HC vóór je bevestigt."
      included="Gebruik muziek waarvoor je rechten hebt. Bij een ondersteunde videoversie kun je later bestaande tekst of ondertitels aanpassen en muziekvolume wijzigen voor 0 HC."
      presetHref="/studio/app/templates/business-product-ad"
      presetLabel="Start met productfoto’s"
      faqs={[
        { q: "Kan ik gratis een video van foto’s maken?", a: "Lokale combinatie van eigen foto’s, tekst en toegestane muziek start geen nieuwe betaalde generatie. Opslag en export blijven begrensd." },
      ]}
    />
  );
}
