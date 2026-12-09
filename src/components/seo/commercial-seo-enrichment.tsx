"use client";

import Link from "next/link";
import { useActiveTranslator } from "@/i18n/client";
import type { TranslationKey } from "@/i18n";

type Variant = "studio" | "pricing" | "signup" | "motion";

const COMPARISON_LINKS: Array<{ href: string; labelKey: TranslationKey }> = [
  { href: "/alternatives/runway", labelKey: "seo.enrichment.links.runway" },
  { href: "/alternatives/capcut", labelKey: "seo.enrichment.links.capcut" },
  { href: "/alternatives/invideo", labelKey: "seo.enrichment.links.invideo" },
  { href: "/alternatives/canva", labelKey: "seo.enrichment.links.canva" },
];

const WORKFLOW_LINKS: Array<{ href: string; labelKey: TranslationKey }> = [
  { href: "/workflows/marketing", labelKey: "seo.enrichment.links.marketingWorkflow" },
  { href: "/workflows/youtuber", labelKey: "seo.enrichment.links.youtubeWorkflow" },
  { href: "/guides/how-to-create-marketing-videos", labelKey: "seo.enrichment.links.marketingGuide" },
];

const PRODUCT_LINKS: Record<Variant, Array<{ href: string; labelKey: TranslationKey }>> = {
  studio: [
    { href: "/animate/instant", labelKey: "seo.enrichment.links.imageToVideo" },
    { href: "/pricing", labelKey: "seo.enrichment.links.pricing" },
    { href: "/signup", labelKey: "seo.enrichment.links.createFree" },
  ],
  pricing: [
    { href: "/studio", labelKey: "seo.enrichment.links.studio" },
    { href: "/animate/instant", labelKey: "seo.enrichment.links.imageToVideo" },
    { href: "/signup", labelKey: "seo.enrichment.links.signup" },
  ],
  signup: [
    { href: "/studio", labelKey: "seo.enrichment.links.openStudio" },
    { href: "/animate/instant", labelKey: "seo.enrichment.links.tryImageToVideo" },
    { href: "/pricing", labelKey: "seo.enrichment.links.viewPricing" },
  ],
  motion: [
    { href: "/studio", labelKey: "seo.enrichment.links.studio" },
    { href: "/pricing", labelKey: "seo.enrichment.links.pricing" },
    { href: "/signup", labelKey: "seo.enrichment.links.signup" },
  ],
};

const COPY_KEYS: Record<Variant, { heading: TranslationKey; body: TranslationKey }> = {
  studio: { heading: "seo.enrichment.studio.heading", body: "seo.enrichment.studio.body" },
  pricing: { heading: "seo.enrichment.pricing.heading", body: "seo.enrichment.pricing.body" },
  signup: { heading: "seo.enrichment.signup.heading", body: "seo.enrichment.signup.body" },
  motion: { heading: "seo.enrichment.motion.heading", body: "seo.enrichment.motion.body" },
};

const FAQ_KEYS: Partial<
  Record<Variant, { heading: TranslationKey; items: Array<{ q: TranslationKey; a: TranslationKey }> }>
> = {
  pricing: {
    heading: "seo.enrichment.pricing.faqHeading",
    items: [
      { q: "seo.enrichment.pricing.faq1.q", a: "seo.enrichment.pricing.faq1.a" },
      { q: "seo.enrichment.pricing.faq2.q", a: "seo.enrichment.pricing.faq2.a" },
    ],
  },
  signup: {
    heading: "seo.enrichment.signup.faqHeading",
    items: [
      { q: "seo.enrichment.signup.faq1.q", a: "seo.enrichment.signup.faq1.a" },
      { q: "seo.enrichment.signup.faq2.q", a: "seo.enrichment.signup.faq2.a" },
    ],
  },
};

type Props = { variant: Variant };

export function CommercialSeoEnrichment({ variant }: Props) {
  const t = useActiveTranslator();
  const productLinks = PRODUCT_LINKS[variant];
  const faqs = FAQ_KEYS[variant];
  const copy = COPY_KEYS[variant];

  return (
    <section
      className="border-t border-zinc-200 bg-zinc-50/80"
      aria-label={t("seo.enrichment.aria")}
    >
      <div className="mx-auto max-w-4xl px-6 py-10 sm:px-10">
        <h2 className="text-lg font-bold text-zinc-900">{t(copy.heading)}</h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600">{t(copy.body)}</p>

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <nav aria-label={t("seo.enrichment.productLinks")}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("seo.enrichment.product")}
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              {productLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="font-medium text-emerald-800 hover:underline">
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t("seo.enrichment.compareLinks")}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("seo.enrichment.compare")}
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              {COMPARISON_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-zinc-700 hover:text-emerald-800 hover:underline">
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
              {WORKFLOW_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-zinc-700 hover:text-emerald-800 hover:underline">
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {faqs ? (
          <div className="mt-8">
            <h3 className="text-sm font-semibold text-zinc-900">{t(faqs.heading)}</h3>
            <dl className="mt-3 space-y-4">
              {faqs.items.map((faq) => (
                <div key={faq.q}>
                  <dt className="text-sm font-medium text-zinc-900">{t(faq.q)}</dt>
                  <dd className="mt-1 text-sm text-zinc-600">{t(faq.a)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
    </section>
  );
}
