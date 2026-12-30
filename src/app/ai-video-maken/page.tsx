import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
    title: "AI-video maken",
    description: "Maak een AI-video van eigen foto’s, tekst en muziek. Lokale bewerkingen blijven zonder nieuwe AI-generatie. Nieuwe AI-beelden en beweging kosten HC.",
    path: "/ai-video-maken",
    locale: "nl",
});

export default function AiVideoMakenPage() {
  return (
    <StudioTopicLanding
      title="AI-video maken"
      intro="Maak een AI-reclamevideo van je productfoto, een uitlegvideo met een Nederlandse stem of een animatiefilm met terugkerende personages. Zet scènes, teksten, dialoog en muziek samen in HomeCheff Studio."
      example="Een restaurant uploadt vijf gerechtenfoto’s, zet de aanbieding van de week als tekst en gebruikt bibliotheekmuziek. Dat kan lokaal. Een foto laten bewegen is een nieuwe AI-handeling."
      input="Eigen foto’s of video, een korte tekst, en optioneel logo, muziek of voice-over waarvoor je rechten hebt."
      steps={["Kies een preset of beschrijf je video in de Studio-chat.", "Upload de gevraagde bestanden.", "Controleer de samenvatting en de kosten.", "Bevestig pas daarna een betaalde productie."]}
      limits="Controleer AI-resultaten vóór publicatie. Een oudere MP4 bevat niet altijd de losse scènes, audio of ondertitels die je voor een gerichte revisie nodig hebt."
      cost="Geen verplicht abonnement. Nieuwe AI-beelden, beweging of stemmen kosten HC. Bekijk het prijsvoorstel in Studio voordat je bevestigt."
      included="Op een ondersteunde videoversie kun je bijvoorbeeld een ondertitel corrigeren of de muziek zachter zetten voor 0 HC. Open Bewerken in je projectenfeed of vraag het in Studio-chat. De originele versie blijft behouden."
      presetHref="/studio/app/templates/business-product-ad"
      presetLabel="Open de productreclame-template"
      faqs={[
        { q: "Kan ik eigen foto’s gebruiken?", a: "Ja. Upload alleen materiaal waarvoor je rechten hebt." },
        { q: "Wat kost een AI-video?", a: "Dat hangt af van nieuwe beelden, beweging, stem en herstel. Een lokale video van bestaande foto’s is iets anders dan een geanimeerde commercial." },
      ]}
    />
  );
}
