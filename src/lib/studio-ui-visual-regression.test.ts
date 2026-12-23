import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { studioPresetCards, presetClickNeverStartsPaidRender } from "./studio-preset-catalog";
import { presetPreviewForCard, presetPreviewForGroup } from "./studio-preset-labels";

test("studio home keeps the AI-first question and hides advanced commercial controls by default", () => {
  const home = readFileSync("src/app/studio/app/page.tsx", "utf8");
  assert.match(home, /Wat wil je maken\?/);
  assert.match(home, /Beschrijf je idee/);
  assert.match(home, /Geavanceerde instellingen/);
  assert.match(home, /\{selection \? \(/);
  assert.doesNotMatch(home, /Creator 20, Pro 80 en Studio 200/);
  assert.match(home, /Een chatbericht start nooit een betaalde productie/);
  assert.match(home, /\+ \{en \? "Add" : "Toevoegen"\}/);
  assert.match(home, /s2-composer/);
  assert.ok(home.indexOf("s2-composer") < home.indexOf("s2-preset-strip"));
  assert.match(home, /Meer in Studio/);
  assert.match(home, /s2-home-stage/);
  assert.doesNotMatch(home, /className="s2-stage"/);
});

test("preset catalog stays complete, public, and opens a template", () => {
  const cards = studioPresetCards();
  assert.equal(cards.length, 70);
  for (const card of cards) {
    assert.equal(presetClickNeverStartsPaidRender(card), true);
    assert.equal(card.href.startsWith("/studio/app/templates/") || card.href.startsWith("/studio/app/series-participation"), true);
    assert.ok(card.previewUrl);
    assert.equal(card.previewUrl?.startsWith("/"), true);
    assert.doesNotMatch(card.previewUrl ?? "", /blob\.vercel-storage|\/api\/studio\//);
    assert.equal(card.previewUrl, `/studio/presets/cards/${card.id}.webp`);
    assert.equal(existsSync(`public${card.previewUrl}`), true);
  }
  assert.equal(new Set(cards.map((card) => card.previewUrl)).size, 70);
  assert.equal(presetPreviewForGroup("business").startsWith("/studio/presets/"), true);
  assert.equal(presetPreviewForCard("business-product-ad", "business"), "/studio/presets/cards/business-product-ad.webp");
  assert.equal(presetPreviewForCard("goal_celebration", "sport"), "/studio/presets/cards/goal_celebration.webp");
});

test("preset library opens the matching template instead of a saved-only notice", () => {
  const library = readFileSync("src/app/studio/app/presets/page.tsx", "utf8");
  assert.match(library, /Open template/);
  assert.match(library, /href=\{preset\.href\}/);
  assert.doesNotMatch(library, /Dit voorbeeld toont alleen de template/);
});

test("customer template and subscription pages stay commercial-safe and readable", () => {
  const template = readFileSync("src/app/studio/app/templates/[id]/page.tsx", "utf8");
  const subscription = readFileSync("src/app/studio/app/account/subscription/page.tsx", "utf8");
  const library = readFileSync("src/app/studio/app/library/page.tsx", "utf8");
  assert.doesNotMatch(template, /Bandbreedte providerkosten/);
  assert.match(template, /s2-template/);
  assert.match(subscription, /s2-plan-grid/);
  assert.match(subscription, /Creator/);
  assert.match(library, /s2-lib-nav/);
});

test("paid AI chat stays blocked in the director contract", () => {
  const director = readFileSync("src/lib/studio-chat-director.ts", "utf8");
  assert.match(director, /paidGenerationAllowed: false/);
});

test("new subscription checkout stays separately gated from HC pack checkout", () => {
  const catalog = readFileSync("src/app/api/billing/catalog/route.ts", "utf8");
  const cards = readFileSync("src/components/billing/subscription-plan-cards.tsx", "utf8");
  const checkout = readFileSync("src/app/api/me/studio-credits/checkout/route.ts", "utf8");
  assert.match(catalog, /subscriptionCheckoutEnabled/);
  assert.match(cards, /subscriptionCheckoutEnabled === true/);
  assert.match(checkout, /SUBSCRIPTION_CHECKOUT_PAUSED/);
});
