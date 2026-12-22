import { HOMECHEFF_BRAND_ICON_PATHS } from "@/lib/homecheff-brand-icon";
import { getCanonicalStudioOrigin } from "@/lib/public-origin";
import { absoluteUrl } from "@/lib/seo/site-metadata";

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
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${absoluteUrl("/help")}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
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
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "EUR",
      url: absoluteUrl("/pricing"),
    },
    publisher: {
      "@type": "Organization",
      name: PARENT_ORG_NAME,
      "@id": PARENT_ORG_ID,
    },
  };
}

export function buildPricingProductJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "HomeCheff Studio HC-pakketten",
    description:
      "Losse HC-pakketten voor HomeCheff Studio. Nieuwe abonnementen blijven dicht zolang de live Stripe-prijs niet gelijk is aan de catalogus. Maandelijkse HC wordt nog niet automatisch bijgeschreven.",
    brand: {
      "@type": "Brand",
      name: PARENT_ORG_NAME,
    },
    url: absoluteUrl("/pricing"),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "EUR",
      lowPrice: "4.99",
      highPrice: "49.99",
      offerCount: 4,
      url: absoluteUrl("/pricing"),
      availability: "https://schema.org/InStock",
    },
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

/** Pricing FAQ — English strings kept for tests and English locale. */
export const PRICING_FAQ_SCHEMA: Array<{ question: string; answer: string }> = [
  {
    question: "Do credits expire?",
    answer:
      "Purchased credit packs do not expire while your account is active. The catalog lists monthly HC for paid plans. Automatic monthly HC is not credited until that grant is switched on.",
  },
  {
    question: "What does a subscription include?",
    answer:
      "Subscriptions add storage and plan benefits. Catalog prices: Creator €15, Pro €29 and Studio €79 per month. Catalog HC amounts are 900, 1,800 and 5,000. Automatic monthly grants are not active. New subscription checkout stays closed while live Stripe prices differ from the catalog.",
  },
  {
    question: "What happens if I cancel my subscription?",
    answer:
      "You keep unused purchased credits. Subscription benefits (storage tiers and pack discounts) end when the paid period ends after cancel-at-period-end.",
  },
  {
    question: "Can I buy credits without subscribing?",
    answer: "Yes. Credit packs work on any plan, including free. Subscribers pay less per pack.",
  },
  {
    question: "Where do I see my balance and receipts?",
    answer:
      "Sign in and open Billing & credits in your account for your balance, transaction history, and subscription management via the Stripe Customer Portal.",
  },
  {
    question: "What is the difference between monthly and yearly?",
    answer:
      "Monthly billing renews each month and you can cancel anytime (at period end). Yearly billing is paid once per year at a lower effective cost than twelve monthly payments.",
  },
];

export const PRICING_FAQ_SCHEMA_NL: Array<{ question: string; answer: string }> = [
  {
    question: "Verlopen credits?",
    answer:
      "Gekochte credits verlopen standaard niet. Bonuscredits uit campagnes kunnen eigen regels hebben. Die zie je bij het toepassen van een code.",
  },
  {
    question: "Wat zit er in een abonnement?",
    answer:
      "Creator, Pro en Studio geven opslag en planvoordelen. De catalogus noemt 900 / 1.800 / 5.000 HC per maand. Die aantallen worden niet automatisch bijgeschreven zolang de maandelijkse toekenning uit staat. Nieuwe abonnementen blijven dicht zolang de live Stripe-prijs niet gelijk is aan de catalogus. HC-pakketten blijven beschikbaar.",
  },
  {
    question: "Wat gebeurt er als ik mijn abonnement opzeg?",
    answer:
      "Je houdt elk credit dat al op je account staat. Planvoordelen stoppen, maar je saldo blijft beschikbaar als prepaid tegoed.",
  },
  {
    question: "Kan ik credits kopen zonder abonnement?",
    answer: "Ja. HC-pakketten werken op elk plan, ook gratis. Abonnees betalen minder per pakket.",
  },
  {
    question: "Waar zie ik mijn saldo en bonnen?",
    answer: "Log in en open Facturatie & credits in je account voor saldo, transactiegeschiedenis en abonnementsbeheer.",
  },
  {
    question: "Wat is het verschil tussen maandelijks en jaarlijks?",
    answer:
      "Maandelijks betaal je per maand en kun je elk moment opzeggen. Jaarlijks betaal je één keer per jaar tegen een lagere prijs. Dezelfde planvoordelen gelden in beide gevallen.",
  },
];

export function pricingFaqSchema(locale: "nl" | "en"): Array<{ question: string; answer: string }> {
  return locale === "en" ? PRICING_FAQ_SCHEMA : PRICING_FAQ_SCHEMA_NL;
}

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
