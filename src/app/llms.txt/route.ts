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

AI Director helps turn a brief into a production proposal. New AI generation uses HomeCheff Credits (HC); check the price before approving. Studio does not require a subscription. See the public pricing page for one-off HC packs and optional plans. Self-service subscriptions are for customers with a Dutch billing address.

HomeCheff is the local marketplace. HomeCheff Studio makes the content. HomeCheff Growth is the growth and promotion layer.

Automatic quality checks can mark a result PASS, FAIL, UNCERTAIN or NEEDS_HUMAN_REVIEW. Uncertain results are never treated as an automatic pass. Customers choose how much automatic repair is allowed. A confirmed cost maximum is meant to be enforced before extra paid retries.

On supported video versions, edits such as changing an existing subtitle or adjusting music volume render for 0 HC. Use Studio chat or choose Edit on a version in the project feed. Each completed revision saves a new version while retaining the original. Older flattened exports may not be editable by layer. The manual production editor does not start paid AI generation.

## Public pages
- Pricing (English): https://studio.homecheff.eu/pricing?lang=en
- Prijzen (Nederlands): https://studio.homecheff.eu/pricing?lang=nl
- Make an AI video: https://studio.homecheff.eu/make-ai-video
- AI-video maken: https://studio.homecheff.eu/ai-video-maken
- Compare AI video tools: https://studio.homecheff.eu/alternatives?lang=en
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
