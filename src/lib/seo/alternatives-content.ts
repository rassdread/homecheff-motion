import type { SeoContentPage } from "@/lib/seo/seo-content-types";
import { enrichSeoContentPage } from "@/lib/seo/seo-internal-link-enricher";
import { getPriorityComparison } from "@/lib/seo/studio-priority-comparisons";
import { ALTERNATIVES_WAVE1_CONTENT, ALTERNATIVE_WAVE1_SLUGS } from "@/lib/seo/seo-wave1-content";
import {
  ALTERNATIVE_WAVE2_SLUGS,
  ALTERNATIVES_WAVE2_CONTENT,
} from "@/lib/seo/seo-wave2-content";

export const ALTERNATIVE_SLUGS = [...ALTERNATIVE_WAVE1_SLUGS, ...ALTERNATIVE_WAVE2_SLUGS, "deevid", "ltx-studio"] as const;

export type AlternativeSlug = (typeof ALTERNATIVE_SLUGS)[number];

const RAW_ALTERNATIVES = {
  ...ALTERNATIVES_WAVE1_CONTENT,
  ...ALTERNATIVES_WAVE2_CONTENT,
};

export const ALTERNATIVES_CONTENT: Record<AlternativeSlug, SeoContentPage> = Object.fromEntries(
  ALTERNATIVE_SLUGS.map((slug) => [
    slug,
    getPriorityComparison(slug, "en") ??
      enrichSeoContentPage(RAW_ALTERNATIVES[slug as keyof typeof RAW_ALTERNATIVES], "alternative"),
  ])
) as Record<AlternativeSlug, SeoContentPage>;

export function getAlternative(slug: string, locale: SeoContentPage["locale"] = "en"): SeoContentPage | null {
  if (!Object.hasOwn(ALTERNATIVES_CONTENT, slug)) return null;
  return getPriorityComparison(slug, locale) ?? ALTERNATIVES_CONTENT[slug as AlternativeSlug];
}

export const ALTERNATIVE_PATHS = ALTERNATIVE_SLUGS.map((s) => `/alternatives/${s}` as const);
