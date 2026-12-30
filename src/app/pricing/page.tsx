import type { Metadata } from "next";
import { PricingPageClient } from "@/components/billing/pricing-page-client";
import { studioHcPacks } from "@/lib/studio-plan-entitlements";
import { isCentralStudioPaidCheckoutEnabled } from "@/lib/studio-central-billing-flags";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export async function generateMetadata({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const locale = await resolveStudioRequestLocale();
  const { lang } = await searchParams;
  return buildPageMetadata({
    title: locale === "nl" ? "Prijzen, HC-pakketten en maandabonnementen" : "Pricing, credit packs and monthly plans",
    description: locale === "nl"
      ? "Maak video zonder verplicht abonnement. Bekijk de losse HC-pakketten, optionele maandabonnementen en kosten voor AI-generatie."
      : "Make videos without a mandatory subscription. See one-off HC packs, optional monthly plans and AI generation costs.",
    path: "/pricing",
    locale,
    requestedLang: typeof lang === "string" ? lang : null,
  });
}

export default function PricingPage() {
  return (
    <PricingPageClient
      packs={studioHcPacks()}
      packCheckoutAvailable={isCentralStudioPaidCheckoutEnabled()}
      actionRates={[
        { nl: "Tekstherkenning in een afbeelding", en: "Text recognition in an image", hc: activeActionHc("ocr_scan") },
        { nl: "Interpretatie binnen het chatbudget", en: "Interpretation within the chat allowance", hc: activeActionHc("assistant_interpret") },
        { nl: "AI-analyse", en: "AI analysis", hc: activeActionHc("ai_analysis") },
        { nl: "Fusion-render", en: "Fusion render", hc: activeActionHc("fusion_render") },
      ]}
    />
  );
}
