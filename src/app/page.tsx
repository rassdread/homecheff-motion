import type { Metadata } from "next";
import { HomePage } from "@/components/landing/home-page";
import { StudioEntityBrief } from "@/components/seo/studio-entity-brief";
import { maybeSilentHydrateWhenEcosystemSessionLikely } from "@/lib/identity/sso/ecosystem-epoch-hydrate";
import { authenticatedStudioEntry } from "@/lib/studio-2-access";
import { getTranslator } from "@/i18n";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { getAuthenticatedUser } from "@/server/auth/session";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolveStudioRequestLocale();
  const t = getTranslator(locale);
  return {
    title: { absolute: t("seo.home.title") },
    description: t("seo.home.description"),
    alternates: {
      canonical: "https://studio.homecheff.eu/",
      languages: {
        "x-default": "https://studio.homecheff.eu/",
        nl: "https://studio.homecheff.eu/",
        "nl-NL": "https://studio.homecheff.eu/",
        en: "https://studio.homecheff.eu/",
      },
    },
    openGraph: {
      title: t("seo.home.title"),
      description: t("seo.home.description"),
      locale: locale === "nl" ? "nl_NL" : "en_GB",
    },
    twitter: {
      card: "summary",
      title: t("seo.home.title"),
      description: t("seo.home.description"),
    },
  };
}

/**
 * SEO 0 — public marketing homepage for cold anonymous / crawlers.
 * If hc_eco_epoch indicates a HomeCheff IdP session → silent Studio auto-entry.
 */
export default async function Home() {
  await maybeSilentHydrateWhenEcosystemSessionLikely("/");
  const user = await getAuthenticatedUser();
  const entry = user ? authenticatedStudioEntry("/", new URLSearchParams()) : null;
  if (entry) redirect(entry);
  return (
    <>
      <HomePage />
      <StudioEntityBrief />
    </>
  );
}
