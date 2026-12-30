import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Kosten AI-video maken",
  description: "Wat een AI-video in HomeCheff Studio kost: lokale bewerkingen, HC voor nieuwe generatie, en waarom een indicatie geen eindfactuur is.",
  path: "/kosten-ai-video",
  locale: "nl",
});

export default function KostenAiVideoPage() {
  return (
    <StudioTopicLanding
      title="Kosten AI-video maken"
      intro="De prijs hangt af van de onderdelen. Een vaste prijs per afbeelding is te grof. Nieuwe AI-beelden, animatie, stem, muziek en lipsync tellen apart. Herstel kan extra kosten, behalve bij een interne technische fout van Studio."
      example="Een bestaande scène aanpassen in tekst of volume is lokaal. Dezelfde scène opnieuw laten genereren is een nieuwe betaalde poging."
      input="Het aantal scènes, of je eigen foto’s hergebruikt, en of je stem, muziek of lipsync nodig hebt."
      steps={["Beschrijf de video.", "Bekijk welke stappen lokaal zijn.", "Bekijk de HC-indicatie.", "Bevestig een maximum voordat betaald werk start."]}
      limits="De prijs van een productie hangt af van je opdracht, lengte en de stappen waarvoor nieuw beeld of geluid nodig is. Niet elke oudere export heeft alle losse onderdelen voor een revisie."
      cost="Je kunt losse HC kopen zonder abonnement. Optionele maandabonnementen bevatten maandelijks HC. De prijspagina toont de actuele tarieven; in Studio zie je de prijs voor jouw opdracht vóór je bevestigt."
      included="Corrigeer bijvoorbeeld tekst of ondertitels, of wijzig het muziekvolume voor 0 HC op een ondersteunde videoversie. De handmatige productie-editor start geen nieuwe AI-generatie."
      presetHref="/abonnementen"
      presetLabel="Bekijk wat inbegrepen is"
      faqs={[
        { q: "Wat gebeurt er als de AI een fout maakt?", a: "Standaard controleer je zelf. Extra betaald herstel blijft binnen een gekozen maximum. Een interne fout wordt niet dubbel doorberekend." },
      ]}
    />
  );
}
