import { parseEcosystemLanguage, type EcosystemLanguage } from "@/lib/ecosystem-locale";

export const PRIORITY_COMPARISON_SLUGS = ["runway", "deevid", "invideo", "ltx-studio"] as const;
export const BILINGUAL_MARKETING_PATHS = new Set([
  "/", "/studio", "/pricing", "/abonnementen", "/faq", "/alternatives", "/hoe-werkt-studio",
  ...PRIORITY_COMPARISON_SLUGS.map((slug) => `/alternatives/${slug}`),
]);

const AI_VIDEO_PATHS = { nl: "/ai-video-maken", en: "/make-ai-video" } as const;

export function fixedMarketingLocale(path: string, lang?: string | null): EcosystemLanguage | null {
  if (path === AI_VIDEO_PATHS.nl) return "nl";
  if (path === AI_VIDEO_PATHS.en) return "en";
  return BILINGUAL_MARKETING_PATHS.has(path) ? parseEcosystemLanguage(lang) : null;
}

export function marketingLanguagePaths(path: string) {
  if (path === AI_VIDEO_PATHS.nl || path === AI_VIDEO_PATHS.en) {
    return { ...AI_VIDEO_PATHS, "x-default": AI_VIDEO_PATHS.en };
  }
  if (!BILINGUAL_MARKETING_PATHS.has(path)) return null;
  return { nl: `${path}?lang=nl`, en: `${path}?lang=en`, "x-default": path };
}
