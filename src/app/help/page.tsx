import { HelpCenterHome } from "@/components/help/help-center-pages";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";

export async function generateMetadata() {
  const locale = await resolveStudioRequestLocale();
  return buildPageMetadata({
    title: locale === "nl" ? "Kenniscentrum" : "Knowledge Center",
    description:
      locale === "nl"
        ? "Hulpartikelen van HomeCheff Studio over credits, abonnementen, video, stem, ondertiteling en de eerste stappen."
        : "Help articles for HomeCheff Studio — credits, subscriptions, video creation, voice, subtitles, translation, publishing, and getting started.",
    path: "/help",
    locale,
  });
}

export default function HelpPage() {
  return <HelpCenterHome />;
}
