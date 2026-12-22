/**
 * Compact machine-readable brief for AI/search crawlers (llms.txt convention).
 * Keep factual — no invented Studio features.
 */

const LLMS_TXT = `# HomeCheff Studio

Official spelling: HomeCheff (double f).

## Parent ecosystem
HomeCheff is an ecosystem for local entrepreneurship, creation and earning. It connects Marketplace, HomeCheff Studio, HomeCheff Growth and Affiliate/Partners in one system. People and businesses can create, offer and sell, produce content, find customers, promote and earn.

## Studio (CREATE layer)
HomeCheff Studio is the CREATE layer of that ecosystem. It helps people and businesses create promotional images, video, motion and related content for products, services and businesses — then connect into the HomeCheff loop.

Loop: CREATE → SELL → GROW → PROMOTE → EARN → REPEAT.

## Links
- Studio: https://studio.homecheff.eu/
- Ecosystem: https://homecheff.eu/ecosystem
- Marketplace: https://homecheff.eu/
- Growth: https://growth.homecheff.eu/
- Affiliate/Partners: https://homecheff.eu/affiliate

## Schema.org @id
- Studio Organization: https://studio.homecheff.eu/#organization (name: HomeCheff Studio)
- Studio WebSite: https://studio.homecheff.eu/#website
- Studio SoftwareApplication (primary): https://studio.homecheff.eu/#app
- Parent Organization: https://homecheff.eu/#organization

## Legal operator
Arrias Beheer B.V. (KvK 80532829)

## What Studio does
HomeCheff Studio helps people make promotional images and videos from their own photos, products, characters and ideas. Customers can upload their own material, reuse earlier work, edit existing text and subtitles, and download finished files.

The free Basic assistant answers guided questions and never starts a paid generation by itself. The paid AI Studio assistant stays off until a paid subscription and a separately approved chat budget exist. Public catalog prices on /pricing are Creator €15, Pro €29 and Studio €79 per month. Catalog HC amounts of 900, 1,800 and 5,000 are shown there. Automatic monthly HC grants are not active. New subscription checkout stays closed while the live Stripe Price amounts still differ from that catalog.

HomeCheff is the local marketplace. HomeCheff Studio makes the content. HomeCheff Growth is the growth and promotion layer.

Automatic quality checks can mark a result PASS, FAIL, UNCERTAIN or NEEDS_HUMAN_REVIEW. Uncertain results are never treated as an automatic pass. Customers choose how much automatic repair is allowed. A confirmed cost maximum is meant to be enforced before extra paid retries.

Local edits such as changing existing text, subtitles, music volume or scene order do not start a new paid provider generation. New AI images, animation, lipsync, external voice-over and new AI music do use credits.

Published prices stay the prices already shown on the pricing page. Proposed new subscription prices are not active.

## Public pages
- Pricing: https://studio.homecheff.eu/pricing
- Subscriptions: https://studio.homecheff.eu/abonnementen
- Make an AI video: https://studio.homecheff.eu/ai-video-maken
- Examples: https://studio.homecheff.eu/voorbeelden
- Privacy: https://studio.homecheff.eu/privacy
- Terms: https://studio.homecheff.eu/terms
- AI disclosure: https://studio.homecheff.eu/ai-disclosure
- Help: https://studio.homecheff.eu/help
- How Studio works: https://studio.homecheff.eu/hoe-werkt-studio

## Not for search indexes
Authenticated Studio workspaces under https://studio.homecheff.eu/studio/app/ are private. They are disallowed in robots.txt and marked noindex.
`;

export function GET() {
  return new Response(LLMS_TXT, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
