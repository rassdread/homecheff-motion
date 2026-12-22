import { JsonLd } from "@/components/seo/json-ld";
import { SingleVideoPlayback } from "@/components/studio-2/single-video-playback";
import { StudioPublicSeo } from "@/components/studio-2/studio-public-seo";
import { buildSoftwareApplicationJsonLd } from "@/lib/seo/structured-data";
import { PUBLIC_PAGE_SEO } from "@/lib/seo/public-pages";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

const seo = PUBLIC_PAGE_SEO.studio;

export const metadata = buildPageMetadata({
  title: "AI-storyboard en productiestudio",
  description:
    "Plan campagnes in AI-storyboards met herbruikbare personages, stem, ondertiteling en publicatie. HomeCheff Studio is de CREATE-laag van het HomeCheff-ecosysteem.",
  path: seo.path,
  locale: "nl",
});

const STUDIO_SCHEMA = buildSoftwareApplicationJsonLd({
  path: seo.path,
  name: "HomeCheff Studio",
  description:
    "Plan campagnes in AI-storyboards met herbruikbare personages, stem, ondertiteling en publicatie. HomeCheff Studio is de CREATE-laag van het HomeCheff-ecosysteem.",
  featureList: [
    "AI storyboard and scene planning",
    "Reusable character and world library",
    "Voice, subtitles, and translation",
    "Image-to-video motion handoff",
    "Multi-channel publishing",
    "Transparent Studio Credits pricing",
    "Free Basic assistant without paid model calls",
    "Automatic quality checks that never treat uncertainty as a pass",
    "Local text, subtitle and music edits without a new paid generation",
  ],
});

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={STUDIO_SCHEMA} />
      <SingleVideoPlayback />
      <StudioPublicSeo>{children}</StudioPublicSeo>
    </>
  );
}
