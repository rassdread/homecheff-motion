import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "Make an AI video",
    description: "Make a promotional video from your own photos, text and music. Local edits do not start a new AI generation. New AI images and motion use HC.",
    path: "/make-ai-video",
    locale: "en",
  }),
  alternates: {
    canonical: "https://studio.homecheff.eu/make-ai-video",
    languages: {
      nl: "https://studio.homecheff.eu/ai-video-maken",
      en: "https://studio.homecheff.eu/make-ai-video",
      "x-default": "https://studio.homecheff.eu/ai-video-maken",
    },
  },
};

export default function MakeAiVideoPage() {
  return (
    <StudioTopicLanding
      lang="en"
      title="Make an AI video"
      intro="HomeCheff Studio is the CREATE layer of HomeCheff. You make promotional video from your own photos, products and text. New AI images, animation, voice or music use HC. Changing existing text, subtitles or volume does not start a new paid generation."
      example="A restaurant uploads five dish photos, adds this week’s offer as text and uses library music. That can stay local. Animating a photo is a new AI action."
      input="Your own photos or video, a short line of text, and optionally a logo, music or voice-over you have rights to use."
      steps={["Choose a preset or describe the video in Studio chat.", "Upload the requested files.", "Check the summary and the cost.", "Confirm only then if a paid production is needed."]}
      limits="AI results can differ from the brief. Automatic checks never pass a result without evidence. Private HomeCheff productions are not published as public examples."
      cost="Local editing of existing material does not start a new provider generation. New AI actions use HC from your balance. Catalog prices are on the pricing page. Proposed preset prices are not active."
      included="The Basic assistant, uploads, local text and the free music library where available. Paid AI chat is not available yet."
      presetHref="/studio/app/templates/business-product-ad"
      presetLabel="Open the product-ad template"
      faqs={[
        { q: "Can I use my own photos?", a: "Yes. Upload only material you have rights to use." },
        { q: "What does an AI video cost?", a: "It depends on new images, motion, voice and repair. A local video from existing photos is not the same as an animated commercial." },
      ]}
    />
  );
}
