import assert from "node:assert/strict";
import test from "node:test";
import { selectPresetSoundtrack } from "@/lib/studio-preset-soundtrack";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { studioPresetProposal } from "@/lib/studio-preset-proposal";

test("reliable person presets receive a cleared catalog soundtrack", () => {
  const intro = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    const complete = studioPresetCards()
      .map((card) => studioPresetProposal(card.id))
      .filter((plan) => plan?.delivery === "complete");
    assert.equal(complete.length, 65);
    const goal = selectPresetSoundtrack("goal_celebration");
    assert.equal(goal?.musicTrackId, "fm_oga_battle_theme_a");
    assert.equal(goal?.ambientTrackId, null);
    assert.equal(goal?.sfx[0]?.file, "impact.wav");
    const skate = selectPresetSoundtrack("skateboard_trick", "ollie");
    const snow = selectPresetSoundtrack("snowboard_jump", "air");
    assert.notEqual(skate?.musicTrackId, snow?.musicTrackId);
    assert.equal(skate?.ambientTrackId, null);
    const summit = selectPresetSoundtrack("mountain_summit");
    assert.equal(summit?.ambientTrackId, "fm_oga_forest_ambience");
    assert.equal(selectPresetSoundtrack("score_goal")?.musicTrackId, "fm_oga_battle_theme_a");
    assert.equal(studioPresetProposal("score_goal")?.delivery, "coming_soon");
  } finally {
    if (intro === undefined) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = intro;
  }
});
