import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Gratis video met foto’s en muziek",
  description: "Maak een eenvoudige video met eigen foto’s, tekst en toegestane muziek zonder nieuwe AI-generatie. Opslag en export blijven begrensd.",
  path: "/gratis-video-fotos-muziek",
  locale: "nl",
});

export default function GratisVideoFotosMuziekPage() {
  return (
    <StudioTopicLanding
      title="Gratis video maken met foto’s en muziek"
      intro="Met eigen foto’s, tekst en toegestane muziek kun je lokaal een eenvoudige video maken. Dat is geen onbeperkte gratis belofte: opslag, rendering en export blijven begrensd."
      example="Een weekaanbieding met drie productfoto’s, een prijs en een nummer uit de gratis muziekbibliotheek."
      input="Eigen foto’s, een korte tekst, en eigen muziek of een toegestaan bibliotheeknummer."
      steps={["Open Studio.", "Upload foto’s.", "Zet tekst en muziek.", "Download het resultaat binnen je limiet."]}
      limits="Nieuwe AI-beelden, animatie, voice-over of AI-muziek kosten HC. Opslag en export vallen onder je gebruikslimieten."
      cost="Met bestaand materiaal kun je lokaal monteren zonder generatiecredits te gebruiken. Je hebt geen abonnement nodig."
      included="Pas op een ondersteunde videoversie bijvoorbeeld een tekst, ondertitel of muziekvolume aan voor 0 HC."
      presetHref="/video-van-fotos"
      presetLabel="Lees hoe een fotovideo werkt"
      faqs={[
        { q: "Kan ik eigen muziek gebruiken?", a: "Ja, als je de rechten hebt. De gratis bibliotheek is een aparte toegestane bron." },
      ]}
    />
  );
}
