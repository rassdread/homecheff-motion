import { notFound } from "next/navigation";
import { SeoContentPageView } from "@/components/seo/seo-content-page";
import {
  ALTERNATIVE_SLUGS,
  getAlternative,
} from "@/lib/seo/alternatives-content";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { BILINGUAL_MARKETING_PATHS } from "@/lib/seo/marketing-locales";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

export function generateStaticParams() {
  return ALTERNATIVE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params, searchParams }: Props) {
  const { slug } = await params;
  const bilingual = BILINGUAL_MARKETING_PATHS.has(`/alternatives/${slug}`);
  const { lang } = bilingual ? await searchParams : { lang: undefined };
  const page = getAlternative(slug, bilingual ? await resolveStudioRequestLocale() : "en");
  if (!page) return {};
  return buildPageMetadata({
    title: page.title,
    description: page.metaDescription,
    path: page.path,
    locale: page.locale,
    requestedLang: typeof lang === "string" ? lang : null,
  });
}

export default async function AlternativePage({ params }: Props) {
  const { slug } = await params;
  const page = getAlternative(slug, BILINGUAL_MARKETING_PATHS.has(`/alternatives/${slug}`)
    ? await resolveStudioRequestLocale()
    : "en");
  if (!page) notFound();
  return <SeoContentPageView page={page} />;
}
