import assert from "node:assert/strict";
import test from "node:test";
import { liveProductionGate } from "./studio-live-production-gate";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { quoteMotion1080p, quoteViduLipsync } from "./studio-2-customer-prices";
import { liveCatalogStillActive } from "./studio-production-price-catalog";
import { introPricingIsActive, STUDIO_INTRO_PRESET_HC } from "./studio-intro-pricing-catalog";
import { planLiveShots } from "./studio-live-shot-plan";
import {
  FASE_573F_TEST_EMAIL,
  fase573fPaidTestAllowed,
  fase573fShieldedQuote,
} from "./studio-fase573f-paid-test";
import { runWithPaidActor } from "./studio-paid-actor";
import { resolveProductionCharacter } from "./studio-character-resolver";
import { parentCharacterIdFromRecord, stampParentCharacterId } from "./studio-character-production-lock";
import { applyTurnToDraft, planCustomerTurn } from "./studio-2-customer-ai";
import { composeCustomerMessage, emptyDraft } from "./studio-2-customer-draft";
import { customerChatDestination } from "./studio-2-customer-intent";

const openEnv = {
  STUDIO_PAID_TEST_573F: "1",
  STUDIO_PAID_TEST_573F_EXPIRES: "2099-01-01T00:00:00.000Z",
};

test("public paid flags stay closed and 1080p stays unpriced", () => {
  assert.equal(paidLiveGenerationAllowed("plate"), false);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
  assert.equal(paidLiveGenerationAllowed("lipsync"), false);
  assert.equal(quoteMotion1080p(5).catalogHc, null);
  assert.equal(quoteViduLipsync(5).catalogHc, null);
  assert.equal(liveCatalogStillActive({}), true);
  assert.equal(introPricingIsActive({}), false);
  assert.equal(Object.keys(STUDIO_INTRO_PRESET_HC).length, 70);
  const blocked = liveProductionGate({ email: FASE_573F_TEST_EMAIL, role: "user", confirmed: true, catalogPriced: false });
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) assert.equal(blocked.code, "PRICE_REQUIRED");
});

test("the temporary paid test opens only for Steve before expiry", () => {
  assert.equal(fase573fPaidTestAllowed(FASE_573F_TEST_EMAIL, openEnv), true);
  assert.equal(fase573fPaidTestAllowed("klant@example.com", openEnv), false);
  assert.equal(fase573fPaidTestAllowed(FASE_573F_TEST_EMAIL, { ...openEnv, STUDIO_PAID_TEST_573F: "0" }), false);
  assert.equal(fase573fPaidTestAllowed(FASE_573F_TEST_EMAIL, { ...openEnv, STUDIO_PAID_TEST_573F_EXPIRES: "2020-01-01T00:00:00.000Z" }), false);
  const previousFlag = process.env.STUDIO_PAID_TEST_573F;
  const previousExpiry = process.env.STUDIO_PAID_TEST_573F_EXPIRES;
  process.env.STUDIO_PAID_TEST_573F = "1";
  process.env.STUDIO_PAID_TEST_573F_EXPIRES = "2099-01-01T00:00:00.000Z";
  try {
    const steve = liveProductionGate({ email: FASE_573F_TEST_EMAIL, role: "user", confirmed: true, catalogPriced: false });
    assert.equal(steve.allowed, true);
    assert.equal(steve.chargeHc, false);
    const other = liveProductionGate({ email: "klant@example.com", role: "user", confirmed: true, catalogPriced: false });
    assert.equal(other.allowed, false);
    if (!other.allowed) assert.equal(other.code, "PRICE_REQUIRED");
    assert.equal(runWithPaidActor(FASE_573F_TEST_EMAIL, () => paidLiveGenerationAllowed("plate")), true);
    assert.equal(runWithPaidActor(FASE_573F_TEST_EMAIL, () => paidLiveGenerationAllowed("motion")), true);
    assert.equal(runWithPaidActor(FASE_573F_TEST_EMAIL, () => paidLiveGenerationAllowed("music")), false);
    assert.equal(runWithPaidActor("klant@example.com", () => paidLiveGenerationAllowed("plate")), false);
    assert.equal(paidLiveGenerationAllowed("plate"), false);
  } finally {
    if (previousFlag == null) delete process.env.STUDIO_PAID_TEST_573F;
    else process.env.STUDIO_PAID_TEST_573F = previousFlag;
    if (previousExpiry == null) delete process.env.STUDIO_PAID_TEST_573F_EXPIRES;
    else process.env.STUDIO_PAID_TEST_573F_EXPIRES = previousExpiry;
  }
});

test("the shielded 1080p quote uses existing catalog and technical HC without changing public prices", () => {
  const plan = planLiveShots({
    messages: ["Maak een fotorealistische commercial van 15 seconden voor HomeCheff. CHEFF presenteert verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16."],
    characters: [{ id: "cheff", name: "CHEFF Realistisch" }],
  });
  const quote = fase573fShieldedQuote(plan.shots);
  assert.equal(plan.catalogPriced, false);
  assert.equal(quote.publicCatalogPriced, false);
  assert.equal(quote.chargeHc, false);
  assert.equal(quote.totalHc, 261);
  assert.equal(quote.expectedProviderUsd, 1.341);
  assert.equal(quote.lines.some((line) => line.action === "motion_render_5s_1080p_turbo" && line.source === "technical_unpriced"), true);
  assert.equal(quote.lines.some((line) => line.action === "lipsync_5s"), true);
  assert.equal(quoteMotion1080p(5).catalogHc, null);
});

test("CHEFF Realistisch keeps the production parent id and does not replace the original", () => {
  const parentId = "cmxgs7c7h000xkw08txg58duk";
  const variantId = "cmy1tpn0f00012j15czoyx3t1";
  const library = [
    {
      id: parentId,
      name: "HomeCheff - The Journey - CHEFF",
      defaultClothing: "White chef toque, white shirt, green tie, green HomeCheff apron, navy trousers, white shoes.",
      defaultAccessories: "White gloves.",
      appearanceMemory: "Round friendly face.",
      voiceLock: true,
      voiceProfile: "victor-recorded-line",
      referenceImageUrl: "https://example.private.blob.vercel-storage.com/cheff.png",
    },
    {
      id: variantId,
      name: "CHEFF Realistisch",
      defaultClothing: "",
      defaultAccessories: "",
      appearanceMemory: "",
      voiceLock: true,
      voiceProfile: "victor-recorded-line",
      visualKeywords: stampParentCharacterId("", parentId),
      referenceStorageKey: `variant-lock:${parentId}`,
      referenceImageUrl: "https://example.private.blob.vercel-storage.com/cheff-realistisch.png",
    },
  ];
  assert.equal(parentCharacterIdFromRecord(library[1]!), parentId);
  const resolved = resolveProductionCharacter({ library, query: { name: "CHEFF Realistisch" } });
  assert.equal(resolved?.characterId, parentId);
  assert.equal(resolved?.variantId, variantId);
  assert.equal(resolved?.parentCharacterId, parentId);
  assert.equal(library[0]?.name, "HomeCheff - The Journey - CHEFF");
});

test("the live trial brief stays a new customer proposal", () => {
  const brief = "Maak een fotorealistische commercial van 15 seconden voor HomeCheff. HomeCheff - The Journey - CHEFF en CHEFF Realistisch presenteren verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling, bestaande muziek en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16, 1080x1920.";
  const turn = planCustomerTurn({ message: brief });
  const draft = applyTurnToDraft({ ...emptyDraft(), prompt: brief }, turn);
  const message = composeCustomerMessage({
    title: null,
    versionNumber: null,
    prompt: brief,
    timecode: draft.timecode,
    spoken: draft.spoken,
    subtitle: draft.subtitle,
    onscreen: draft.onscreen,
    website: draft.website,
    notes: { ...draft.notes, ...(draft.musicVolume !== 1 ? { Muziekvolume: String(draft.musicVolume) } : {}) },
  });
  assert.equal(draft.musicVolume, 1);
  assert.equal(customerChatDestination(message, false).to, "proposal");
});
