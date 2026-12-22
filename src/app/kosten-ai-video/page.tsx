import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";

export const metadata: Metadata = {
  title: { absolute: "Kosten AI-video maken | HomeCheff Studio" },
  description: "Wat een AI-video in HomeCheff Studio kost: lokale bewerkingen, HC voor nieuwe generatie, en waarom een indicatie geen eindfactuur is.",
  alternates: {
    canonical: "/kosten-ai-video",
    languages: { nl: "/kosten-ai-video", "x-default": "/kosten-ai-video" },
  },
};

export default function KostenAiVideoPage() {
  return (
    <StudioTopicLanding
      title="Kosten AI-video maken"
      intro="De prijs hangt af van de onderdelen. Een vaste prijs per afbeelding is te grof. Nieuwe AI-beelden, animatie, stem, muziek en lipsync tellen apart. Herstel kan extra kosten, behalve bij een interne technische fout van Studio."
      example="Een bestaande scène aanpassen in tekst of volume is lokaal. Dezelfde scène opnieuw laten genereren is een nieuwe betaalde poging."
      input="Het aantal scènes, of je eigen foto’s hergebruikt, en of je stem, muziek of lipsync nodig hebt."
      steps={["Beschrijf de video.", "Bekijk welke stappen lokaal zijn.", "Bekijk de HC-indicatie.", "Bevestig een maximum voordat betaald werk start."]}
      limits="De drie interne HomeCheff-films zijn een eerste praktijkbenchmark, geen statistisch gemiddelde voor alle klanten. Ontbrekende kostengegevens blijven onbekend."
      cost="Live klanttarieven blijven de bestaande catalogus tot financiële goedkeuring. Voorgestelde presetprijzen zijn niet actief. HC-pakketten blijven de huidige aankooproute zolang maandelijkse bijschrijving uit staat."
      included="Prijsuitleg, abonnementenoverzicht en de melding dat automatische maandelijkse HC nog niet wordt bijgeschreven."
      presetHref="/abonnementen"
      presetLabel="Bekijk wat inbegrepen is"
      faqs={[
        { q: "Wat gebeurt er als de AI een fout maakt?", a: "Standaard controleer je zelf. Extra betaald herstel blijft binnen een gekozen maximum. Een interne fout wordt niet dubbel doorberekend." },
      ]}
    />
  );
}
