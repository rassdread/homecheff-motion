import { HOMECHEFF_BRAND_ICON_PATHS } from "@/lib/homecheff-brand-icon";
import { getCanonicalStudioOrigin } from "@/lib/public-origin";
import { absoluteUrl } from "@/lib/seo/site-metadata";
import { studioHcPacks } from "@/lib/studio-plan-entitlements";
import { pricingFaqSchema } from "@/lib/seo/pricing-faq";

const SITE_NAME = "HomeCheff Studio";
/** Studio product Organization — distinct from parent brand HomeCheff. */
const ORGANIZATION_NAME = "HomeCheff Studio";
const PARENT_ORG_NAME = "HomeCheff";
const PARENT_ORG_ID = "https://homecheff.eu/#organization";
const PARENT_WEBSITE_ID = "https://homecheff.eu/#website";
const STUDIO_ORG_DESCRIPTION =
  "HomeCheff Studio is the CREATE layer of the HomeCheff ecosystem — tools to create promotional images, video, motion and related content for products, services and businesses.";

function softwareApplicationId(path?: string): string {
  const origin = getCanonicalStudioOrigin();
  if (path === "/animate/instant") return `${origin}/#motion-app`;
  return `${origin}/#app`;
}

export function buildOrganizationJsonLd() {
  const origin = getCanonicalStudioOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: ORGANIZATION_NAME,
    description: STUDIO_ORG_DESCRIPTION,
    url: origin,
    logo: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
    brand: {
      "@type": "Brand",
      name: PARENT_ORG_NAME,
    },
    parentOrganization: { "@id": PARENT_ORG_ID },
    sameAs: [
      "https://homecheff.eu",
      "https://homecheff.eu/ecosystem",
      "https://www.linkedin.com/company/homecheff",
    ],
  };
}

export function buildWebSiteJsonLd() {
  const origin = getCanonicalStudioOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    isPartOf: { "@id": PARENT_WEBSITE_ID },
    publisher: {
      "@type": "Organization",
      name: PARENT_ORG_NAME,
      "@id": PARENT_ORG_ID,
    },
  };
}

export function buildSoftwareApplicationJsonLd(input?: {
  path?: string;
  name?: string;
  description?: string;
  featureList?: string[];
}) {
  const path = input?.path ?? "/";
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": softwareApplicationId(path),
    name: input?.name ?? SITE_NAME,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Web",
    url: absoluteUrl(path),
    image: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
    description:
      input?.description ??
      "HomeCheff Studio is the CREATE layer of the HomeCheff ecosystem — AI video production with image-to-video, storyboards, voice, subtitles, translation, and publishing.",
    isPartOf: { "@id": PARENT_ORG_ID },
    provider: { "@id": PARENT_ORG_ID },
    featureList: input?.featureList ?? [
      "AI storyboard planning",
      "Image-to-video motion",
      "Character and voice library",
      "Subtitles and translation",
      "Multi-channel publishing",
    ],
    publisher: {
      "@type": "Organization",
      name: PARENT_ORG_NAME,
      "@id": PARENT_ORG_ID,
    },
  };
}

export function buildPricingProductJsonLd(locale: "nl" | "en" = "nl", available = false) {
  const prices = studioHcPacks().map((pack) => pack.priceEur);
  const url = `${absoluteUrl("/pricing")}?lang=${locale}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: locale === "nl" ? "HomeCheff Studio HC-pakketten" : "HomeCheff Studio HC packs",
    description: locale === "nl"
      ? "Losse HC-pakketten voor nieuwe AI-generaties, zonder verplicht abonnement."
      : "One-off HC packs for new AI generation, without a mandatory subscription.",
    brand: {
      "@type": "Brand",
      name: PARENT_ORG_NAME,
    },
    url,
    ...(available && { offers: {
      "@type": "AggregateOffer",
      priceCurrency: "EUR",
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: prices.length,
      url,
    } }),
  };
}

export function buildMotionVideoObjectJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: "HomeCheff Image to Video",
    description:
      "Turn still images into AI motion clips with HomeCheff Studio — part of the HomeCheff ecosystem CREATE layer — storyboard-ready exports for social and campaigns.",
    contentUrl: absoluteUrl("/animate/instant"),
    thumbnailUrl: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
    uploadDate: "2025-01-01",
    publisher: {
      "@type": "Organization",
      name: ORGANIZATION_NAME,
      "@id": `${getCanonicalStudioOrigin()}/#organization`,
    },
  };
}

export function buildHowToJsonLd(input: {
  name: string;
  description: string;
  path: string;
  steps: Array<{ name: string; text: string }>;
}) {
  if (input.steps.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    step: input.steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  };
}

export function extractHowToStepsFromSections(
  sections: Array<{ heading: string; paragraphs: string[] }>
): Array<{ name: string; text: string }> {
  return sections
    .filter((s) => /^step\s+\d+/i.test(s.heading) || /^stap\s+\d+/i.test(s.heading))
    .map((s) => ({
      name: s.heading,
      text: s.paragraphs.join(" ").slice(0, 500),
    }))
    .slice(0, 8);
}

export function buildSeoLandingJsonLd(input: {
  title: string;
  description: string;
  path: string;
  breadcrumbs: Array<{ name: string; path: string }>;
  faqs?: Array<{ question: string; answer: string }>;
  sections?: Array<{ heading: string; paragraphs: string[] }>;
  includeArticle?: boolean;
}) {
  const schemas: Array<Record<string, unknown>> = [
    buildBreadcrumbJsonLd(input.breadcrumbs),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: input.title,
      description: input.description,
      url: absoluteUrl(input.path),
      isPartOf: {
        "@type": "WebSite",
        name: SITE_NAME,
        url: absoluteUrl("/"),
      },
    },
  ];
  if (input.includeArticle !== false && input.path.startsWith("/guides/")) {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: input.title,
      description: input.description,
      url: absoluteUrl(input.path),
      image: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
      publisher: {
        "@type": "Organization",
        name: SITE_NAME,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
        },
      },
      mainEntityOfPage: absoluteUrl(input.path),
    });
  }
  if (input.faqs && input.faqs.length > 0) {
    schemas.push(buildFaqPageJsonLd(input.faqs));
  }
  if (input.sections) {
    const howTo = buildHowToJsonLd({
      name: input.title,
      description: input.description,
      path: input.path,
      steps: extractHowToStepsFromSections(input.sections),
    });
    if (howTo) schemas.push(howTo);
  }
  return schemas;
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function buildFaqPageJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export { pricingFaqSchema };
export const PRICING_FAQ_SCHEMA = pricingFaqSchema("en");
export const PRICING_FAQ_SCHEMA_NL = pricingFaqSchema("nl");

export function buildHelpArticleJsonLd(input: {
  title: string;
  description: string;
  path: string;
  categoryLabel: string;
}) {
  return [
    buildBreadcrumbJsonLd([
      { name: "Help", path: "/help" },
      { name: input.categoryLabel, path: "/help" },
      { name: input.title, path: input.path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: input.title,
      description: input.description,
      url: absoluteUrl(input.path),
      image: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
      publisher: {
        "@type": "Organization",
        name: SITE_NAME,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl(HOMECHEFF_BRAND_ICON_PATHS.source),
        },
      },
      mainEntityOfPage: absoluteUrl(input.path),
    },
  ];
}

export function buildCollectionPageJsonLd(input: {
  title: string;
  description: string;
  path: string;
  breadcrumbs: Array<{ name: string; path: string }>;
  items: Array<{ name: string; path: string }>;
}) {
  return [
    buildBreadcrumbJsonLd(input.breadcrumbs),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: input.title,
      description: input.description,
      url: absoluteUrl(input.path),
      hasPart: input.items.map((item) => ({
        "@type": "WebPage",
        name: item.name,
        url: absoluteUrl(item.path),
      })),
    },
  ];
}
