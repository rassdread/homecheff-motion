import { JsonLd } from "@/components/seo/json-ld";
import { CommercialSeoEnrichment } from "@/components/seo/commercial-seo-enrichment";
import {
  buildFaqPageJsonLd,
  buildPricingProductJsonLd,
  pricingFaqSchema,
} from "@/lib/seo/structured-data";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { isCentralStudioPaidCheckoutEnabled } from "@/lib/studio-central-billing-flags";

export default async function PricingLayout({ children }: { children: React.ReactNode }) {
  const locale = await resolveStudioRequestLocale();
  return (
    <>
      <JsonLd data={[
        buildPricingProductJsonLd(locale, isCentralStudioPaidCheckoutEnabled()),
        buildFaqPageJsonLd(pricingFaqSchema(locale)),
      ]} />
      {children}
      <CommercialSeoEnrichment variant="pricing" />
    </>
  );
}
