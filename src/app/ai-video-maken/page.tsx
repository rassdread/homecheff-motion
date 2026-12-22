import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "AI-video maken",
    description: "Maak een AI-video van eigen foto’s, tekst en muziek. Lokale bewerkingen blijven zonder nieuwe AI-generatie. Nieuwe AI-beelden en beweging kosten HC.",
    path: "/ai-video-maken",
    locale: "nl",
  }),
  alternates: {
    canonical: "https://studio.homecheff.eu/ai-video-maken",
    languages: {
      nl: "https://studio.homecheff.eu/ai-video-maken",
      en: "https://studio.homecheff.eu/make-ai-video",
      "x-default": "https://studio.homecheff.eu/ai-video-maken",
    },
  },
};

export default function AiVideoMakenPage() {
  return (
    <StudioTopicLanding
      title="AI-video maken"
      intro="HomeCheff Studio is de CREATE-laag van HomeCheff. Je maakt promotionele video van eigen foto’s, producten en tekst. Nieuwe AI-beelden, animatie, stem of muziek gebruiken HC. Bestaande tekst, ondertiteling of volume wijzigen start geen nieuwe betaalde generatie."
      example="Een restaurant uploadt vijf gerechtenfoto’s, zet de aanbieding van de week als tekst en gebruikt bibliotheekmuziek. Dat kan lokaal. Een foto laten bewegen is een nieuwe AI-handeling."
      input="Eigen foto’s of video, een korte tekst, en optioneel logo, muziek of voice-over waarvoor je rechten hebt."
      steps={["Kies een preset of beschrijf je video in de Studio-chat.", "Upload de gevraagde bestanden.", "Controleer de samenvatting en de kosten.", "Bevestig pas daarna een betaalde productie."]}
      limits="AI-resultaten kunnen afwijken. Automatische controle keurt niets goed zonder bewijs. Privéproducties van HomeCheff staan niet als openbare voorbeelden online."
      cost="Lokale montage van bestaand materiaal start geen nieuwe providerkosten. Nieuwe AI-handelingen gebruiken HC uit je saldo. De catalogusprijzen staan op de prijspagina. Nieuwe presetprijzen zijn nog niet actief."
      included="De Basisassistent, uploads, lokale tekst en de gratis muziekbibliotheek waar beschikbaar. Betaalde AI-chat is nog niet beschikbaar."
      presetHref="/studio/app/templates/business-product-ad"
      presetLabel="Open de productreclame-template"
      faqs={[
        { q: "Kan ik eigen foto’s gebruiken?", a: "Ja. Upload alleen materiaal waarvoor je rechten hebt." },
        { q: "Wat kost een AI-video?", a: "Dat hangt af van nieuwe beelden, beweging, stem en herstel. Een lokale video van bestaande foto’s is iets anders dan een geanimeerde commercial." },
      ]}
    />
  );
}
