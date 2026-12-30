import { UniverseWhyStudioPage } from "@/components/suite/universe/universe-why-studio-page";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export async function generateMetadata({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const locale = await resolveStudioRequestLocale();
  const { lang } = await searchParams;
  return buildPageMetadata({
    title: locale === "nl" ? "Zo werkt Studio: maken en reviseren" : "How Studio works: create and revise",
    description: locale === "nl"
      ? "Van opdracht en kostenvoorstel naar een video. Hergebruik bestaand materiaal en bewerk ondersteunde versies via chat of de productie-editor."
      : "Go from brief and quote to a finished video. Reuse your assets and revise supported versions in chat or the production editor.",
    path: "/hoe-werkt-studio",
    locale,
    requestedLang: typeof lang === "string" ? lang : null,
  });
}

export default function HoeWerktStudioPage() {
  return <UniverseWhyStudioPage />;
}
