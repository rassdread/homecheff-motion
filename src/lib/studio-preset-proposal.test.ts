import assert from "node:assert/strict";
import test from "node:test";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { presetFollowUpBlocked, presetMotionPrompt, presetStartImage, studioPresetIsComingSoon, studioPresetProposal } from "@/lib/studio-preset-proposal";

test("prepared presets keep their recipe, and only reliable one-photo presets are orderable", () => {
  const intro = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    const cards = studioPresetCards();
    assert.equal(cards.length, 70);
    const plans = cards.map((card) => studioPresetProposal(card.id));
    assert.equal(plans.filter((plan) => plan?.orderable).length, 65);
    assert.deepEqual(plans.filter((plan) => plan?.comingSoon).map((plan) => plan?.id), [
      "score_goal", "free_kick", "business-product-ad", "business-location", "business-series-guest",
    ]);
    const goal = studioPresetProposal("goal_celebration");
    assert.equal(goal?.seconds, 8);
    assert.equal(goal?.checkoutHc, 98);
    const introOffCheckout = process.env.STUDIO_INTRO_PRICING_V567C;
    delete process.env.STUDIO_INTRO_PRICING_V567C;
    assert.equal(studioPresetProposal("goal_celebration")?.checkoutHc, 122);
    process.env.STUDIO_INTRO_PRICING_V567C = introOffCheckout;
    assert.equal(goal?.catalogHc, 264);
    assert.equal(goal?.delivery, "complete");
    assert.equal(plans.filter((plan) => plan?.delivery === "complete").length, 65);
    assert.equal(plans.filter((plan) => plan?.delivery === "silent").length, 0);
    const introOff = process.env.STUDIO_INTRO_PRICING_V567C;
    delete process.env.STUDIO_INTRO_PRICING_V567C;
    assert.equal(studioPresetProposal("goal_celebration")?.delivery, "complete");
    process.env.STUDIO_INTRO_PRICING_V567C = introOff;
    assert.match(presetMotionPrompt("goal_celebration") ?? "", /football stadium|football pitch/);
    assert.match(presetMotionPrompt("goal_celebration") ?? "", /Duration exactly 8 seconds/);
    assert.match(presetMotionPrompt("goal_celebration") ?? "", /matching sport kit/);
    assert.equal(studioPresetIsComingSoon("score_goal"), true);
    assert.equal(studioPresetIsComingSoon("goal_celebration"), false);
    assert.equal(presetFollowUpBlocked(["Ik wil een video van een doelpuntviering in een voetbalstadion, met de persoon op mijn bijgevoegde foto."]), null);
    assert.equal(presetFollowUpBlocked(["Doelpunt vieren met muziek"]), null);
    assert.match(presetFollowUpBlocked(["Doelpunt vieren met voice-over"]) ?? "", /Spraak/);
    assert.deepEqual(presetStartImage([
      { kind: "image", id: "photo1" },
      { kind: "image", id: "shirt", role: "outfit" },
    ]), { kind: "image", id: "photo1", role: "reference", segment: 1 });
    assert.equal(presetStartImage([{ kind: "image", id: "a" }, { kind: "image", id: "b" }]), null);
  } finally {
    if (intro === undefined) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = intro;
  }
});
