import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";

export const metadata: Metadata = {
  title: { absolute: "Gratis video met foto’s en muziek | HomeCheff Studio" },
  description: "Maak een eenvoudige video met eigen foto’s, tekst en toegestane muziek zonder nieuwe AI-generatie. Opslag en export blijven begrensd.",
  alternates: {
    canonical: "/gratis-video-fotos-muziek",
    languages: { nl: "/gratis-video-fotos-muziek", "x-default": "/gratis-video-fotos-muziek" },
  },
};

export default function GratisVideoFotosMuziekPage() {
  return (
    <StudioTopicLanding
      title="Gratis video maken met foto’s en muziek"
      intro="Met eigen foto’s, tekst en toegestane muziek kun je lokaal een eenvoudige video maken. Dat is geen onbeperkte gratis belofte: opslag, rendering en export blijven begrensd."
      example="Een weekaanbieding met drie productfoto’s, een prijs en een nummer uit de gratis muziekbibliotheek."
      input="Eigen foto’s, een korte tekst, en eigen muziek of een toegestaan bibliotheeknummer."
      steps={["Open Studio.", "Upload foto’s.", "Zet tekst en muziek.", "Download het resultaat binnen je limiet."]}
      limits="Nieuwe AI-beelden, animatie, voice-over of AI-muziek zijn niet gratis. Servercapaciteit is eindig."
      cost="Deze lokale route start geen nieuwe providergeneratie. Er blijven wel infrastructuurkosten voor HomeCheff, daarom horen quota bij het gratis niveau."
      included="Tekst, ondertiteling, volume, volgorde, eindkaart en de Basisassistent."
      presetHref="/video-van-fotos"
      presetLabel="Lees hoe een fotovideo werkt"
      faqs={[
        { q: "Kan ik eigen muziek gebruiken?", a: "Ja, als je de rechten hebt. De gratis bibliotheek is een aparte toegestane bron." },
      ]}
    />
  );
}
