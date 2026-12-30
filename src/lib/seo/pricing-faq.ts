import { getTranslator, type Locale } from "@/i18n";

export function pricingFaqSchema(locale: Locale) {
  const t = getTranslator(locale);
  return ([1, 2, 3, 4, 5] as const).map((id) => ({
    question: t(`pricing.faq.q${id}`),
    answer: t(`pricing.faq.a${id}`),
  }));
}
