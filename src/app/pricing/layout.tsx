import { JsonLd } from "@/components/seo/json-ld";
import { CommercialSeoEnrichment } from "@/components/seo/commercial-seo-enrichment";
import {
  buildFaqPageJsonLd,
  buildPricingProductJsonLd,
  pricingFaqSchema,
} from "@/lib/seo/structured-data";
import { buildPageMetadata } from "@/lib/seo/site-metadata";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";

export const metadata = buildPageMetadata({
  title: "Prijzen",
  description:
    "HomeCheff Studio prijzen: Creator €15, Pro €29 en Studio €79 per maand, plus losse HC-pakketten. Maandelijkse HC uit de catalogus wordt nog niet automatisch bijgeschreven.",
  path: "/pricing",
  locale: "nl",
});

export default async function PricingLayout({ children }: { children: React.ReactNode }) {
  const locale = await resolveStudioRequestLocale();
  return (
    <>
      <JsonLd data={[buildPricingProductJsonLd(), buildFaqPageJsonLd(pricingFaqSchema(locale))]} />
      {children}
      <CommercialSeoEnrichment variant="pricing" />
    </>
  );
}
