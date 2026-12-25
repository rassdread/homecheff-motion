import assert from "node:assert/strict";
import test from "node:test";
import { customerLlmAllowedFor, customerLlmLiveAllowed } from "./studio-2-customer-ai";
import { creativeSystemPrompt, liveCreativeChatAllowed, parseCreativeModelProposal } from "./studio-chat-creative";
import { liveProductionGate } from "./studio-live-production-gate";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { runWithPaidActor } from "./studio-paid-actor";
import {
  FASE_575_CHAT_CEILING_USD,
  FASE_575_MEDIA_CEILING_USD,
  FASE_575_TEST_EMAIL,
  fase575ChatCeilings,
  fase575CheffOpeningShot,
  fase575CustomerLlmAllowed,
  fase575PaidTestAllowed,
  fase575TransformationOnly,
} from "./studio-fase575-test-access";
import { quoteMotion1080p, quoteViduLipsync } from "./studio-2-customer-prices";
import { draftFromConversation } from "./studio-chat-production-draft";
import { classifyChatDirectorIntent } from "./studio-chat-director";

const llmEnv = {
  OPENAI_API_KEY: "sk-test",
  STUDIO_CUSTOMER_LLM_TEST_575: "1",
  STUDIO_CUSTOMER_LLM_TEST_575_EXPIRES: "2099-01-01T00:00:00.000Z",
};

const paidEnv = {
  STUDIO_PAID_TEST_575: "1",
  STUDIO_PAID_TEST_575_EXPIRES: "2099-01-01T00:00:00.000Z",
};

test("public customer LLM stays closed and the 5.75 test opens only for Steve", () => {
  assert.equal(customerLlmLiveAllowed({}), false);
  assert.equal(customerLlmLiveAllowed({ STUDIO_CUSTOMER_LLM: "1", OPENAI_API_KEY: "sk-test" }), true);
  assert.equal(fase575CustomerLlmAllowed(FASE_575_TEST_EMAIL, llmEnv), true);
  assert.equal(fase575CustomerLlmAllowed("klant@example.com", llmEnv), false);
  assert.equal(fase575CustomerLlmAllowed(FASE_575_TEST_EMAIL, { ...llmEnv, STUDIO_CUSTOMER_LLM_TEST_575: "0" }), false);
  assert.equal(fase575CustomerLlmAllowed(FASE_575_TEST_EMAIL, { ...llmEnv, STUDIO_CUSTOMER_LLM_TEST_575_EXPIRES: "2020-01-01T00:00:00.000Z" }), false);
  assert.equal(customerLlmAllowedFor(FASE_575_TEST_EMAIL, llmEnv), true);
  assert.equal(customerLlmAllowedFor("klant@example.com", llmEnv), false);
  assert.equal(liveCreativeChatAllowed(FASE_575_TEST_EMAIL), false);
  assert.equal(fase575ChatCeilings(FASE_575_TEST_EMAIL, llmEnv)?.totalUsd, FASE_575_CHAT_CEILING_USD);
  assert.equal(FASE_575_CHAT_CEILING_USD, 0.5);
  assert.equal(FASE_575_MEDIA_CEILING_USD, 2.5);
});

test("the 5.75 paid test stays scoped and public prices stay unpriced", () => {
  assert.equal(paidLiveGenerationAllowed("plate"), false);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
  assert.equal(quoteMotion1080p(5).catalogHc, null);
  assert.equal(quoteViduLipsync(5).catalogHc, null);
  const blocked = liveProductionGate({ email: FASE_575_TEST_EMAIL, role: "user", confirmed: true, catalogPriced: false });
  assert.equal(blocked.allowed, false);
  const previousFlag = process.env.STUDIO_PAID_TEST_575;
  const previousExpiry = process.env.STUDIO_PAID_TEST_575_EXPIRES;
  process.env.STUDIO_PAID_TEST_575 = "1";
  process.env.STUDIO_PAID_TEST_575_EXPIRES = "2099-01-01T00:00:00.000Z";
  try {
    assert.equal(fase575PaidTestAllowed(FASE_575_TEST_EMAIL), true);
    assert.equal(fase575PaidTestAllowed("klant@example.com"), false);
    const steve = liveProductionGate({ email: FASE_575_TEST_EMAIL, role: "user", confirmed: true, catalogPriced: false });
    assert.equal(steve.allowed, true);
    assert.equal(steve.chargeHc, false);
    assert.equal(runWithPaidActor(FASE_575_TEST_EMAIL, () => paidLiveGenerationAllowed("plate")), true);
    assert.equal(runWithPaidActor(FASE_575_TEST_EMAIL, () => paidLiveGenerationAllowed("motion")), true);
    assert.equal(runWithPaidActor(FASE_575_TEST_EMAIL, () => paidLiveGenerationAllowed("speech")), false);
    assert.equal(runWithPaidActor(FASE_575_TEST_EMAIL, () => paidLiveGenerationAllowed("lipsync")), false);
    assert.equal(runWithPaidActor("klant@example.com", () => paidLiveGenerationAllowed("plate")), false);
  } finally {
    if (previousFlag == null) delete process.env.STUDIO_PAID_TEST_575;
    else process.env.STUDIO_PAID_TEST_575 = previousFlag;
    if (previousExpiry == null) delete process.env.STUDIO_PAID_TEST_575_EXPIRES;
    else process.env.STUDIO_PAID_TEST_575_EXPIRES = previousExpiry;
  }
  void paidEnv;
});

test("the first paid 5.75 shot is a CHEFF start-end transformation", () => {
  const brief = "Ik wil een affiliatefilm waarin CHEFF transformeert naar een fotorealistisch personage.";
  assert.equal(fase575TransformationOnly([brief]), true);
  const shot = fase575CheffOpeningShot({
    originalName: "HomeCheff - The Journey - CHEFF",
    realisticName: "CHEFF Realistisch",
  });
  assert.equal(shot.motionMode, "start_end");
  assert.deepEqual(shot.characters, ["HomeCheff - The Journey - CHEFF"]);
  assert.deepEqual(shot.endCharacters, ["CHEFF Realistisch"]);
  assert.equal(shot.lipsync, false);
  assert.match(shot.prompt, /original CHEFF mascot/);
  assert.match(shot.prompt, /blank green apron/);
  assert.match(shot.prompt, /no clothing text/);
  assert.match(shot.endPrompt, /photorealistic CHEFF/);
  assert.match(shot.endPrompt, /blank green apron/);
});

test("a full affiliate film request stays a new idea", () => {
  const brief = "Ik wil een spectaculaire cinematografische affiliatefilm voor HomeCheff maken waarin onze bestaande personages CHEFF, RASTA en DESIGNER vanuit hun originele mascottevorm transformeren naar fotorealistische personages en de echte wereld betreden.";
  assert.equal(classifyChatDirectorIntent(brief), "new_idea");
  assert.equal(classifyChatDirectorIntent("Maak een fotorealistische versie van CHEFF."), "style_conversion");
  assert.equal(
    classifyChatDirectorIntent("CHEFF mag als eerste transformeren. Houd de toon mysterieus.", [brief]),
    "other",
  );
});

test("studio replies stay beside the customer conversation", () => {
  const draft = draftFromConversation(["Ik wil een affiliatefilm met CHEFF."]);
  draft.studioReplies = ["Mooi idee. Wil je een transformatie of meteen realistisch?"];
  assert.deepEqual(draft.conversation, ["Ik wil een affiliatefilm met CHEFF."]);
  assert.equal(draft.studioReplies?.[0]?.includes("transformatie"), true);
});

test("vision usage is priced from official gpt-4o-mini token rates", async () => {
  const { priceGpt4oMiniUsage } = await import("./studio-cost-estimates");
  assert.equal(priceGpt4oMiniUsage({ prompt_tokens: 1000, completion_tokens: 100 }), 0.00021);
  assert.equal(priceGpt4oMiniUsage({ prompt_tokens: 1000 }), null);
});

test("live plate budget uses a ceiling above the old DALL-E estimate", async () => {
  const { LIVE_IMAGE_EDIT_MAX_USD, OPENAI_DALLE3_IMAGE_USD } = await import("./studio-cost-estimates");
  assert.equal(OPENAI_DALLE3_IMAGE_USD, 0.04);
  assert.equal(LIVE_IMAGE_EDIT_MAX_USD > 0.0889, true);
  assert.equal(LIVE_IMAGE_EDIT_MAX_USD * 2 + 0.325 < FASE_575_MEDIA_CEILING_USD, true);
});

test("creative chat keeps a short customer reply and does not invent prices", () => {
  const prompt = creativeSystemPrompt();
  assert.match(prompt, /maximaal 80 woorden/);
  assert.match(prompt, /Vraag de klant niet om een tariefkaart/);
  const recovered = parseCreativeModelProposal({ summary: "1080p en lipsync zijn publiek ongeprijsd." });
  assert.equal(recovered?.summary.includes("ongeprijsd"), true);
});
