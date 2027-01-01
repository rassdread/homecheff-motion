import assert from "node:assert/strict";
import test from "node:test";
import { buildCustomerProposal } from "./studio-2-customer-proposal";
import { buildChatPriceInsight } from "./studio-chat-price-insight";
import { customerFacingIncludedMonthlyHc, publicMonthlyHcCopy, studioPlanEntitlements, subscriptionHcGrantEnabled } from "./studio-plan-entitlements";
import { decideSubscriptionHcGrant } from "./studio-subscription-hc-grant";
import { introPresetHc, STUDIO_INTRO_PRESET_HC } from "./studio-intro-pricing-catalog";
import { quoteIntroProduction } from "./studio-intro-production-quote";
import { activeActionHc, activePresetHc, liveCatalogStillActive } from "./studio-production-price-catalog";
import { isNewStudioSubscriptionCheckoutEnabled } from "./studio-subscription-checkout-guard";
import { studioPresetCards } from "./studio-preset-catalog";

test("customer grant copy follows the central catalog while local mint stays off", () => {
  assert.equal(subscriptionHcGrantEnabled({}), false);
  assert.equal(decideSubscriptionHcGrant({ plan: "studio", invoiceId: "in_local", env: {} }).grantHc, 0);
  assert.equal(customerFacingIncludedMonthlyHc("studio"), 5000);
  assert.match(publicMonthlyHcCopy(studioPlanEntitlements({})[3]!), /5\.000 HC per maand inbegrepen/);
});

test("one price source keeps live debit rates while intro stays inactive", () => {
  assert.equal(liveCatalogStillActive({}), true);
  assert.equal(activeActionHc("image_generation", {}), 12);
  assert.equal(activeActionHc("motion_render_5s_720p_turbo", {}), 80);
  assert.equal(activeActionHc("lipsync_talking_avatar", {}), 100);
  assert.equal(activeActionHc("motion_render_5s_1080p_turbo", {}), 82);
  assert.equal(activeActionHc("motion_render_8s_1080p_turbo", {}), 99);
  assert.equal(activeActionHc("image_generation", { STUDIO_INTRO_PRICING_V567C: "on" }), 8);
  assert.equal(activeActionHc("motion_render_5s_1080p_turbo", { STUDIO_INTRO_PRICING_V567C: "on" }), 62);
  assert.equal(activeActionHc("motion_render_8s_1080p_turbo", { STUDIO_INTRO_PRICING_V567C: "on" }), 79);
  assert.equal(activePresetHc("street_interview", {}), null);
  assert.equal(activePresetHc("street_interview", { STUDIO_INTRO_PRICING_V567C: "on" }), 287);
  assert.equal(activePresetHc("business-series-guest", { STUDIO_INTRO_PRICING_V567C: "on" }), null);
  assert.equal(Object.keys(STUDIO_INTRO_PRESET_HC).length, 70);
  assert.equal(studioPresetCards().length, 70);
  assert.equal(introPresetHc("business-series-guest"), 0);
});

test("chat estimate never spends HC and reuse stays free", () => {
  const quieter = buildCustomerProposal({ messages: ["Maak de achtergrondmuziek van deze bestaande video iets zachter."] });
  const quieterInsight = buildChatPriceInsight({ proposal: quieter, availableHc: 40 });
  assert.equal(quieter.totalHc, 0);
  assert.equal(quieterInsight.consumedHc, 0);
  assert.equal(quieterInsight.chatMessageSpendsHc, false);
  assert.equal(quieterInsight.approvalRequired, true);
  assert.equal(quieterInsight.remainingHc, 40);

  const image = buildCustomerProposal({ messages: ["Maak een professionele productfoto van dit gerecht."] });
  const imageInsight = buildChatPriceInsight({ proposal: image, availableHc: 5 });
  assert.equal(image.hcConsumed, 0);
  assert.equal(image.executable, false);
  assert.equal(imageInsight.chatMessageSpendsHc, false);
  if (image.totalKnown) {
    assert.equal(imageInsight.insufficientBalance, 5 < image.totalHc);
  }

  const voice = buildCustomerProposal({
    messages: ["Maak een professionele bedrijfsfilm van 60 seconden met een rustige Nederlandse voice-over."],
  });
  assert.equal(voice.costs.find((line) => line.action === "voice_generation")?.hc, 8);
  const voiceOnlyKnown = voice.costs.filter((line) => line.status === "priced").reduce((sum, line) => sum + (line.hc ?? 0), 0);
  const lowBalance = buildChatPriceInsight({
    proposal: { ...voice, totalKnown: true, totalHc: voiceOnlyKnown },
    availableHc: 5,
  });
  assert.equal(lowBalance.insufficientBalance, true);
  assert.equal(lowBalance.remainingHc, 5 - voiceOnlyKnown);

  const followUps = [
    "Maak de muziek zachter.",
    "Pas de ondertiteling aan.",
    "Verleng de eindkaart.",
    "Maak een andere taalversie.",
  ];
  for (const prompt of followUps) {
    const proposal = buildCustomerProposal({ messages: [prompt] });
    assert.equal(proposal.totalHc, 0);
    assert.equal(proposal.hcConsumed, 0);
    assert.equal(proposal.executable, false);
  }

  const scene = buildCustomerProposal({ messages: ["Verander alleen scène 3."] });
  assert.equal(scene.hcConsumed, 0);
  assert.equal(scene.executable, false);

  const reuseEpisode = buildCustomerProposal({ messages: ["Gebruik dezelfde personages in een nieuwe aflevering."] });
  assert.equal(reuseEpisode.costs.some((line) => line.action === "character_reuse" && line.hc === 0), true);
  assert.equal(reuseEpisode.hcConsumed, 0);

  const first = buildCustomerProposal({ messages: ["Maak de muziek zachter."] });
  const second = buildCustomerProposal({ messages: ["Maak de muziek zachter."] });
  assert.equal(first.totalHc, second.totalHc);
  assert.equal(first.hcConsumed, 0);

  const followUp = quoteIntroProduction({
    reusedImages: 4,
    reusedMotionBlocks: 4,
    reusedLipsyncBlocks: 2,
    reusedVoices: 2,
    montage: true,
    languageVersion: true,
  });
  assert.equal(followUp.totalHc, 0);

  const preset = quoteIntroProduction({
    presetId: "street_interview",
    images: 5,
    motionBlocks5s1080: 5,
    lipsyncBlocks5s: 2,
  });
  const presetAgain = quoteIntroProduction({
    presetId: "street_interview",
    images: 5,
    motionBlocks5s1080: 5,
    lipsyncBlocks5s: 2,
  });
  assert.equal(preset.totalHc, 287);
  assert.equal(preset.bundledActionsExcluded, true);
  assert.equal(presetAgain.totalHc, preset.totalHc);
});

test("subscription checkout stays closed unless the owner flag is on", () => {
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({}), false);
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), true);
});
