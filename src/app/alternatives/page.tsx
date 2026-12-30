import { SeoContentHubPage } from "@/components/seo/seo-content-hub-page";
import { getAlternative } from "@/lib/seo/alternatives-content";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { PRIORITY_COMPARISON_SLUGS } from "@/lib/seo/marketing-locales";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";

const PATH = "/alternatives";

const copy = {
  nl: {
    title: "AI-videotools vergelijken",
    description: "Vergelijk HomeCheff Studio met Runway, DeeVid AI, invideo en LTX Studio op workflow, kosten en revisies.",
    intro: "Welke tool past bij je video? Vergelijk beeldgeneratie, montage, hergebruik, credits en abonnementen met dezelfde voorbeeldopdracht.",
  },
  en: {
    title: "Compare AI video tools",
    description: "Compare HomeCheff Studio with Runway, DeeVid AI, invideo and LTX Studio on workflow, pricing and revisions.",
    intro: "Which tool suits your video? Compare generation, editing, reuse, credits and subscriptions against the same sample brief.",
  },
};

export async function generateMetadata({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const locale = await resolveStudioRequestLocale();
  const { lang } = await searchParams;
  return buildPageMetadata({ ...copy[locale], path: PATH, locale, requestedLang: typeof lang === "string" ? lang : null });
}

export default async function AlternativesIndexPage() {
  const locale = await resolveStudioRequestLocale();
  const t = copy[locale];
  const items = PRIORITY_COMPARISON_SLUGS.flatMap((slug) => {
    const page = getAlternative(slug, locale);
    return page ? [{ href: `${page.path}?lang=${locale}`, label: page.h1 }] : [];
  });
  return (
    <SeoContentHubPage
      title={t.title}
      metaDescription={t.description}
      path={`${PATH}?lang=${locale}`}
      hubLabel={locale === "nl" ? "Vergelijkingen" : "Comparisons"}
      h1={t.title}
      intro={t.intro}
      items={items}
      locale={locale}
    />
  );
}
