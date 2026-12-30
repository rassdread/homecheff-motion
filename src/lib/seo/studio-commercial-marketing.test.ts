import assert from "node:assert/strict";
import { test } from "node:test";
import sitemap from "@/app/sitemap";
import { fixedMarketingLocale, PRIORITY_COMPARISON_SLUGS } from "@/lib/seo/marketing-locales";
import { getAlternative } from "@/lib/seo/alternatives-content";
import { marketingAlternates } from "@/lib/seo/site-metadata";
import { buildPricingProductJsonLd } from "@/lib/seo/structured-data";
import { studioHcPacks } from "@/lib/studio-plan-entitlements";

test("marketing URLs have real reciprocal language variants and keep private routes unchanged", () => {
  const nl = marketingAlternates("/pricing", "nl");
  const en = marketingAlternates("/pricing", "en");
  assert.deepEqual(nl?.languages, en?.languages);
  assert.equal(nl?.canonical, nl?.languages.nl);
  assert.equal(en?.canonical, en?.languages.en);
  assert.equal(marketingAlternates("/make-ai-video", "nl")?.canonical, "https://studio.homecheff.eu/make-ai-video");
  assert.equal(fixedMarketingLocale("/ai-video-maken", "en"), "nl");
  assert.equal(fixedMarketingLocale("/studio/app", "en"), null);
  assert.equal(fixedMarketingLocale("/account/billing", "nl"), null);
  assert.equal(fixedMarketingLocale("/pricing", "xx"), null);
});

test("sitemap lists public variants once and excludes app and customer media", () => {
  const prev = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = "production";
    const entries = sitemap();
    assert.equal(new Set(entries.map(({ url }) => url)).size, entries.length);
    for (const slug of PRIORITY_COMPARISON_SLUGS) {
      for (const locale of ["nl", "en"] as const) {
        const url = `https://studio.homecheff.eu/alternatives/${slug}?lang=${locale}`;
        assert.equal(entries.find((entry) => entry.url === url)?.alternates?.languages?.[locale], url);
      }
    }
    assert.ok(entries.every(({ url }) => !/\/studio\/app|\/studio\/videos|\/api\/|\/account/.test(url)));
    process.env.VERCEL_ENV = "preview";
    assert.deepEqual(sitemap(), []);
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
  }
});

test("priority comparisons have differentiated, localized guidance tied to first-party sources", () => {
  for (const slug of PRIORITY_COMPARISON_SLUGS) {
    const en = getAlternative(slug, "en");
    const nl = getAlternative(slug, "nl");
    assert.ok(en?.sources && nl?.sources, slug);
    assert.notEqual(en.intro, nl.intro, slug);
    assert.ok(en.sources.links.every(({ href }) => href.startsWith("https://")), slug);
    assert.ok(en.sections.some(({ paragraphs }) => paragraphs.some((p) => p.includes("0 HC"))), slug);
  }
});

test("credit pack structured data uses public catalog prices only when checkout is available", () => {
  const product = buildPricingProductJsonLd("en", true);
  assert.equal(product.offers?.offerCount, studioHcPacks().length);
  assert.equal(product.offers?.lowPrice, Math.min(...studioHcPacks().map((p) => p.priceEur)));
  assert.equal(buildPricingProductJsonLd("nl", false).offers, undefined);
});
