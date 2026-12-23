import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  }
  assert.equal(presetPreviewForGroup("business").startsWith("/studio/presets/"), true);
  assert.equal(presetPreviewForCard("business-product-ad", "business"), "/studio/presets/business.svg");
  assert.equal(presetPreviewForCard("goal_celebration", "sport"), "/studio/presets/sport.svg");
});

test("preset library opens the matching template instead of a saved-only notice", () => {
  const library = readFileSync("src/app/studio/app/presets/page.tsx", "utf8");
  assert.match(library, /Open template/);
  assert.match(library, /href=\{preset\.href\}/);
  assert.doesNotMatch(library, /Dit voorbeeld toont alleen de template/);
});

test("paid AI chat stays blocked in the director contract", () => {
  const director = readFileSync("src/lib/studio-chat-director.ts", "utf8");
  assert.match(director, /paidGenerationAllowed: false/);
});
