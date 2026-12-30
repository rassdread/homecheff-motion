"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CreditPricingCatalog } from "@/components/billing/credit-pricing-catalog";
import { SubscriptionPlanCards } from "@/components/billing/subscription-plan-cards";
import {
  ConversionSurfacePricingSticky,
  GuestConversionStrip,
} from "@/components/billing/conversion-surface";
import { AppCard } from "@/components/ui/app-card";
import { GradientButton } from "@/components/ui/gradient-button";
import { useActiveTranslator, useLocale } from "@/i18n/client";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useStudioCheckout } from "@/hooks/use-studio-checkout";
import { trackBillingConversionEvent } from "@/lib/billing-conversion-analytics";
import { brand } from "@/lib/brand";
import { formatPriceEur } from "@/lib/format-price-eur";
import { pricingFaqSchema } from "@/lib/seo/pricing-faq";

export function PricingPageClient({ packs, packCheckoutAvailable, actionRates }: {
  packs: { id: string; hcGrant: number; priceEur: number }[];
  packCheckoutAvailable: boolean;
  actionRates: { nl: string; en: string; hc: number | null }[];
}) {
  const t = useActiveTranslator();
  const [locale] = useLocale();
  const isNl = locale === "nl";
  const session = useAuthSession();
  const checkout = useStudioCheckout("/account/billing");
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    trackBillingConversionEvent("pricing_view", { source: "pricing_page" });
  }, []);

  return (
    <main className={`flex-1 ${brand.softGradientBg}`}>
      <section className="mx-auto w-full max-w-4xl px-6 py-12 sm:px-10 sm:py-16">
        <header className="max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: brand.studioGreen }}
          >
            {t("pricing.label")}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
            {t("pricing.title")}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-zinc-200">{t("pricing.subtitle")}</p>
        </header>

        {session.resolved && !session.user ? (
          <div className="mt-8">
            <GuestConversionStrip source="pricing_guest" variant="hero" theme="light" />
          </div>
        ) : null}

        <AppCard className="mt-8 bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-zinc-900">{isNl ? "Losse HC-pakketten" : "One-off HC packs"}</h2>
          <p className="mt-2 text-sm text-zinc-600">
            {isNl ? "Koop tegoed voor nieuwe AI-generaties. Geen abonnement nodig." : "Buy credits for new AI generation. No subscription required."}
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2" data-testid="public-price-facts">
            {packs.map((pack) => (
              <li key={pack.id} className="flex items-center justify-between gap-3 rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-900">
                <strong>{pack.hcGrant.toLocaleString(locale)} HC</strong>
                <span>{formatPriceEur(pack.priceEur, locale)}</span>
              </li>
            ))}
          </ul>
          {packCheckoutAvailable && session.resolved && (
            <Link href={session.user ? "/account/billing" : "/signup?next=%2Faccount%2Fbilling"} prefetch={false}
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-[#006D52] underline">
              {session.user
                ? (isNl ? "Naar HC-pakketten in je account" : "Open HC packs in your account")
                : (isNl ? "Maak een account voor losse HC" : "Create an account to buy HC")}
            </Link>
          )}
        </AppCard>

        <AppCard className="mt-6 bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-zinc-900">{t("pricing.includedTitle")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">{t("pricing.includedBody")}</p>
          <p className="mt-3 text-sm">
            <Link href={isNl ? "/ai-video-maken" : "/make-ai-video"} className="font-semibold text-[#006D52] underline">{t("pricing.howStudioWorks")}</Link>
            {" · "}
            <Link href={`/abonnementen?lang=${locale}`} className="font-semibold text-[#006D52] underline">
              {isNl ? "Wat zit er bij een abonnement?" : "What does a subscription include?"}
            </Link>
          </p>
        </AppCard>

        <AppCard className="mt-10 bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-zinc-900">{t("pricing.plans.sectionTitle" as never)}</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            {t("pricing.plans.sectionIntro" as never)}
          </p>
          <p className="mt-2 text-sm text-zinc-600">
            {isNl
              ? "Online afsluiten is bedoeld voor klanten met een Nederlands factuuradres. Prijzen staan in euro’s."
              : "Self-service subscriptions are for customers with a Dutch billing address. Prices are in euros."}
          </p>
          <div className="mt-6">
            <SubscriptionPlanCards
              theme="light"
              loadingPlanId={checkout.loadingPackId}
              onSubscribe={(planId, interval) => {
                if (!session.user) {
                  window.location.href = "/signup?next=%2Faccount%2Fbilling";
                  return;
                }
                void checkout.startCheckout("subscription", planId, { billingInterval: interval });
              }}
            />
            {checkout.error ? (
              <p className="mt-3 text-sm text-red-600">{checkout.error}</p>
            ) : null}
          </div>
        </AppCard>

        <div className="mt-10 space-y-6">
          <AppCard className="bg-white p-6 sm:p-8">
            <h2 className="text-lg font-bold text-zinc-900">{t("pricing.credits.title")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">{t("pricing.credits.body")}</p>
          </AppCard>

          <AppCard className="bg-white p-6 sm:p-8">
            <h2 className="text-lg font-bold text-zinc-900">{t("pricing.motion.title")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">{t("pricing.motion.body")}</p>
          </AppCard>

          <AppCard className="bg-white p-6 sm:p-8">
            <h2 className="text-lg font-bold text-zinc-900">{t("pricing.studio.title")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">{t("pricing.studio.body")}</p>
          </AppCard>

        <AppCard className="bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-zinc-900">{t("pricing.catalog.sectionTitle" as never)}</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            {t("pricing.catalog.sectionIntro" as never)}
          </p>
          <div className="mt-6">
            <CreditPricingCatalog full showDescriptions />
          </div>
          <details className="mt-4 rounded-lg border border-zinc-200 p-4 text-sm text-zinc-800">
            <summary className="cursor-pointer font-semibold">
              {isNl ? "Tekstherkenning, chat en analyse" : "Text recognition, chat and analysis"}
            </summary>
            <dl className="mt-3 space-y-2" data-testid="public-action-rates">
              {actionRates.map((rate) => (
                <div key={rate.en} className="flex items-start justify-between gap-3">
                  <dt>{rate[locale]}</dt>
                  <dd className="shrink-0">{rate.hc === null
                    ? (isNl ? "Geen klantprijs" : "No customer price")
                    : `${rate.hc.toLocaleString(locale)} HC`}</dd>
                </div>
              ))}
            </dl>
          </details>
        </AppCard>

        <AppCard className="bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-zinc-900">{t("pricing.faq.title")}</h2>
            <ul className="mt-4 space-y-2">
              {pricingFaqSchema(locale).map((row, index) => {
                const expanded = openFaq === index;
                return (
                  <li key={row.question} className="rounded-lg border border-zinc-200">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(expanded ? null : index)}
                      className="flex w-full min-h-[44px] items-start justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-zinc-900"
                      aria-expanded={expanded}
                    >
                      <span>{row.question}</span>
                      <span className="text-zinc-400">{expanded ? "−" : "+"}</span>
                    </button>
                    {expanded ? (
                      <p className="border-t border-zinc-100 px-4 py-3 text-sm leading-relaxed text-zinc-600">
                        {row.answer}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </AppCard>
        </div>

        {session.resolved && session.user ? <ConversionSurfacePricingSticky /> : null}

        <div className="mt-10 flex flex-col items-start gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          {session.resolved && session.user ? (
            <>
              <Link
                href="/account/billing"
                prefetch={false}
                className="inline-flex min-h-[44px] items-center rounded-full border border-[#006D52]/30 bg-[#006D52]/5 px-6 py-3 text-sm font-semibold text-[#006D52] hover:bg-[#006D52]/10"
              >
                {t("pricing.billingLink")} →
              </Link>
              <Link
                href="/mijn-verbruik"
                prefetch={false}
                className="inline-flex min-h-[44px] items-center rounded-full border border-zinc-200 bg-white px-6 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t("pricing.usageLink")} →
              </Link>
            </>
          ) : (
            <GradientButton href="/signup" className="min-h-[44px] px-8">
              {t("nav.getStarted")}
            </GradientButton>
          )}
          <Link
            href="/"
            prefetch={false}
            className="text-sm font-semibold text-zinc-600 hover:text-zinc-900 hover:underline"
          >
            {t("pricing.createLink")} →
          </Link>
        </div>
      </section>
    </main>
  );
}
