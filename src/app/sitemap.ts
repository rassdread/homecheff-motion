import type { MetadataRoute } from "next";
import { marketingAlternates, publicMarketingUrl, SEO_SITEMAP_PATHS } from "@/lib/seo/site-metadata";
import { BILINGUAL_MARKETING_PATHS } from "@/lib/seo/marketing-locales";

function priorityForPath(path: string): number {
  if (path === "/") return 1;
  if (path === "/pricing" || path === "/studio" || path === "/animate/instant") return 0.9;
  if (path.startsWith("/alternatives/") || path.startsWith("/guides/")) return 0.75;
  if (path.startsWith("/workflows/")) return 0.72;
  if (path === "/alternatives" || path === "/guides" || path === "/workflows") return 0.78;
  if (path.startsWith("/help/")) return 0.6;
  return 0.7;
}

export default function sitemap(): MetadataRoute.Sitemap {
  if (process.env.VERCEL_ENV === "preview") return [];
  return [...new Set(SEO_SITEMAP_PATHS)].flatMap((path) => {
    const alternates = marketingAlternates(path);
    const fields = {
      priority: priorityForPath(path),
      ...(alternates && { alternates: { languages: alternates.languages } }),
    };
    return alternates && BILINGUAL_MARKETING_PATHS.has(path)
      ? [
          { ...fields, url: alternates.canonical },
          { ...fields, url: alternates.languages.nl },
          { ...fields, url: alternates.languages.en },
        ]
      : [{ ...fields, url: publicMarketingUrl(path) }];
  });
}
