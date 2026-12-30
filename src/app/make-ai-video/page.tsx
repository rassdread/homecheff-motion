import type { Metadata } from "next";
import { StudioTopicLanding } from "@/components/seo/studio-topic-landing";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
    title: "Make an AI video",
    description: "Make a promotional video from your own photos, text and music. Local edits do not start a new AI generation. New AI images and motion use HC.",
    path: "/make-ai-video",
    locale: "en",
});

export default function MakeAiVideoPage() {
  return (
    <StudioTopicLanding
      lang="en"
      title="Make an AI video"
      intro="Turn a product photo into an AI product video, create an explainer with a voice-over, or reuse character references across scenes in an animated story. Put scenes, text, dialogue and music together in HomeCheff Studio."
      example="A restaurant uploads five dish photos, adds this week’s offer as text and uses library music. That can stay local. Animating a photo is a new AI action."
      input="Your own photos or video, a short line of text, and optionally a logo, music or voice-over you have rights to use."
      steps={["Choose a preset or describe the video in Studio chat.", "Upload the requested files.", "Check the summary and the cost.", "Confirm only then if a paid production is needed."]}
      limits="Review AI results before publishing. An older MP4 may not contain the separate scenes, audio or subtitles needed for a targeted edit."
      cost="No mandatory subscription. Generating new images, motion or voices uses HC. Check the Studio quote before confirming."
      included="On a supported video version, fix a subtitle or turn down the music for 0 HC. Choose Edit in your project feed or ask Studio chat. The original version stays intact."
      presetHref="/studio/app/templates/business-product-ad"
      presetLabel="Open the product-ad template"
      faqs={[
        { q: "Can I use my own photos?", a: "Yes. Upload only material you have rights to use." },
        { q: "What does an AI video cost?", a: "It depends on new images, motion, voice and repair. A local video from existing photos is not the same as an animated commercial." },
      ]}
    />
  );
}
