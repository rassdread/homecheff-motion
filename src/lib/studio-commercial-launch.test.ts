import assert from "node:assert/strict";
import test from "node:test";
import { quoteMotion1080p, quoteViduLipsync } from "./studio-2-customer-prices";
import { customerChatBudgetAllows, customerChatBudgetFor } from "./studio-customer-chat-budget";
import { quoteLiveCustomerProduction } from "./studio-live-customer-quote";
import { liveCatalogPriced } from "./studio-live-shot-plan";
import { activeActionHc, activePresetHc } from "./studio-production-price-catalog";
import {
  isNewStudioSubscriptionCheckoutEnabled,
  isNewStudioYearlyCheckoutEnabled,
} from "./studio-subscription-checkout-guard";
import { liveProductionGate } from "./studio-live-production-gate";
import { studioActionToCentralHcAction } from "@/server/studio-account/studio-central-hc-spend-policy";

const introEnv = { STUDIO_INTRO_PRICING_V567C: "on" };

test("intro activation prices 1080p, lipsync, voice and sfx for the customer quote", () => {
  assert.equal(quoteMotion1080p(5).catalogHc, 82);
  assert.equal(quoteViduLipsync(5).catalogHc, null);
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    assert.equal(activeActionHc("image_generation"), 8);
    assert.equal(activeActionHc("motion_render_5s_720p_turbo"), 55);
    assert.equal(activeActionHc("motion_render_5s_1080p_turbo"), 62);
    assert.equal(activeActionHc("motion_render_8s_1080p_turbo"), 79);
    assert.equal(activeActionHc("lipsync_5s"), 20);
    assert.equal(activeActionHc("lipsync_talking_avatar"), 118);
    assert.equal(activeActionHc("voice_generation"), 8);
    assert.equal(activeActionHc("sfx_generation"), 11);
    assert.equal(activeActionHc("scene_generation"), 8);
    assert.equal(activeActionHc("storyboard_generation"), 4);
    assert.equal(activeActionHc("image_edit"), 14);
    assert.equal(activeActionHc("publish_mp4_export"), 0);
    assert.equal(activeActionHc("montage_local"), 0);
    assert.equal(activeActionHc("ai_analysis"), 8);
    assert.equal(activeActionHc("fusion_render"), 8);
    assert.equal(activeActionHc("studio_orchestrator_production"), 0);
    assert.equal(activeActionHc("subtitle_transcription"), 4);
    assert.equal(activeActionHc("translation_export"), 9);
    assert.equal(activeActionHc("transformation_session"), 6);
    assert.equal(activeActionHc("assistant_interpret"), 0);
    assert.equal(activeActionHc("ocr_scan"), 3);
    assert.equal(studioActionToCentralHcAction("scene_generation"), "image_generation");
    assert.equal(studioActionToCentralHcAction("character_generation"), "image_generation");
    assert.equal(quoteMotion1080p(5).catalogHc, 62);
    assert.equal(quoteMotion1080p(8).catalogHc, 79);
    assert.equal(quoteMotion1080p(10).catalogHc, 124);
    assert.equal(quoteViduLipsync(5).catalogHc, 20);
    assert.equal(activePresetHc("street_interview"), 287);
    assert.equal(activePresetHc("business-series-guest"), null);
    assert.equal(liveCatalogPriced([{ seconds: 5, lipsync: true }]), true);
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
  void introEnv;
});

test("a confirmed customer production quote includes 1080p, voice, lipsync and sfx", () => {
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    const quote = quoteLiveCustomerProduction(
      [{ seconds: 5, speech: "Hallo", lipsync: true }],
      { sfx: 2, music: true },
    );
    assert.equal(quote.priced, true);
    assert.equal(quote.totalHc, 8 + 8 + 62 + 20 + 8 + 22 + 22);
    const reused = quoteLiveCustomerProduction([
      { seconds: 5, speech: "Hallo", lipsync: true, plateUrl: "plate", speechUrl: "voice", motionUrl: "clip", lipsyncUrl: "lips" },
    ]);
    assert.equal(reused.totalHc, 0);
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
});

test("customer live production still needs confirmation and a catalog price", () => {
  const blocked = liveProductionGate({ email: "klant@example.com", role: "user", confirmed: true, catalogPriced: false });
  assert.equal(blocked.allowed, false);
  const ready = liveProductionGate({ email: "klant@example.com", role: "user", confirmed: true, catalogPriced: true });
  assert.equal(ready.allowed, true);
  if (ready.allowed) assert.equal(ready.chargeHc, true);
});

test("paid chat budgets stay plan-capped and free accounts stay on the basic assistant", () => {
  assert.equal(customerChatBudgetFor("free").monthlyUsd, 0);
  assert.equal(customerChatBudgetFor("creator").monthlyUsd, 2);
  assert.equal(customerChatBudgetFor("pro").monthlyUsd, 8);
  assert.equal(customerChatBudgetFor("studio").monthlyUsd, 8);
  assert.equal(customerChatBudgetAllows({ plan: "free", monthlyUsd: 0, dailyUsd: 0, monthlyTurns: 0, dailyTurns: 0, nextUsd: 0.01 }).ok, false);
  assert.equal(customerChatBudgetAllows({ plan: "creator", monthlyUsd: 1.99, dailyUsd: 0.1, monthlyTurns: 2, dailyTurns: 1, nextUsd: 0.02 }).ok, false);
  assert.equal(customerChatBudgetAllows({ plan: "creator", monthlyUsd: 0.2, dailyUsd: 0.1, monthlyTurns: 2, dailyTurns: 1, nextUsd: 0.02 }).ok, true);
});

test("monthly checkout can open without yearly checkout", () => {
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({}), false);
  assert.equal(isNewStudioYearlyCheckoutEnabled({}), false);
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), true);
  assert.equal(isNewStudioYearlyCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), false);
  assert.equal(isNewStudioYearlyCheckoutEnabled({
    STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1",
    STUDIO_SUBSCRIPTION_YEARLY_CHECKOUT_ENABLED: "1",
  }), true);
});
