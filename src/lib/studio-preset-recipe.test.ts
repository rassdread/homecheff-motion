import assert from "node:assert/strict";
import test from "node:test";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { studioPresetProposal } from "@/lib/studio-preset-proposal";
import { presetPlatePrompt, presetRecipeMotionPrompt, quoteStudioPresetRecipe, readPresetChoices, studioPresetRecipe } from "@/lib/studio-preset-recipe";
import { presetActionsFor } from "@/lib/studio-preset-actions";
import { presetStartImage } from "@/lib/studio-preset-proposal";

test("all 65 active presets share one executable recipe contract", () => {
  const intro = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    const active = studioPresetCards().filter((card) => studioPresetProposal(card.id)?.orderable);
    assert.equal(active.length, 65);
    for (const card of active) {
      const recipe = studioPresetRecipe(card.id);
      const quote = quoteStudioPresetRecipe(card.id);
      assert.ok(recipe, card.id);
      assert.equal(recipe?.seconds, 8);
      assert.equal(recipe?.preparePlate, true);
      assert.ok((recipe?.questions.length ?? 0) >= 3);
      assert.ok(recipe?.questions.every((question) => question.choices.some((choice) => choice.id === "studio")));
      assert.equal(quote?.totalHc, studioPresetProposal(card.id)?.checkoutHc);
      assert.ok((quote?.totalHc ?? 0) >= 79);
      assert.equal(quote?.lines.some((line) => line.action === "image_generation"), true);
    }
    const goal = studioPresetRecipe("goal_celebration");
    assert.equal(goal?.title, "Doelpunt vieren");
    assert.ok(goal?.questions.some((question) => question.id === "celebration"));
    assert.match(goal?.generatedAmbience?.prompt ?? "", /crowd/i);
    const choices = readPresetChoices(goal!, ["Viering: Knieslide", "Geluid: Beide", "Camera: Laat Studio kiezen"]);
    assert.equal(choices.celebration, "slide");
    assert.equal(choices.sound, "both");
    assert.equal(choices.camera, "follow");
    assert.equal(quoteStudioPresetRecipe("goal_celebration", ["Geluid: Muziek"])?.totalHc, 87);
    const ownShirt = presetPlatePrompt(goal!, readPresetChoices(goal!, ["Kleding: Eigen shirtreferentie"]));
    assert.match(ownShirt, /shirt reference|shirtreferentie/i);
    assert.doesNotMatch(ownShirt, /Behoud de kleding van de bronfoto/);
    const arabianChoices = readPresetChoices(goal!, ["Viering: Arabier-salto", "Geluid: Beide"]);
    const arabianMotion = presetRecipeMotionPrompt(goal!, arabianChoices) ?? "";
    const arabianPlate = presetPlatePrompt(goal!, arabianChoices);
    assert.match(arabianMotion, /PRIMARY ACTION:.*arabian/i);
    assert.match(arabianMotion, /half twist/i);
    assert.doesNotMatch(arabianMotion, /lifts one fist, then opens both arms/);
    assert.match(arabianPlate, /full body visible/i);
    assert.match(arabianPlate, /Start frame for this action/i);
    assert.ok(presetActionsFor("skateboard_trick").some((item) => item.id === "ollie"));
    assert.ok(presetActionsFor("snowboard_jump").some((item) => item.id === "air"));
    assert.ok(presetActionsFor("basketball_dunk_celebration").some((item) => item.id === "jumpshot"));
    assert.ok(presetActionsFor("moonwalk").some((item) => item.id === "moonwalk"));
    assert.equal(studioPresetRecipe("skateboard_trick")?.questions.some((question) => question.id === "action"), true);
    for (const card of active) {
      const recipe = studioPresetRecipe(card.id)!;
      const choices = readPresetChoices(recipe, ["Viering: Arabier-salto", "Actie: Ollie", "Geluid: Beide"]);
      const motion = presetRecipeMotionPrompt(recipe, choices) ?? "";
      const plate = presetPlatePrompt(recipe, choices);
      assert.match(motion, /Duration exactly 8 seconds/);
      assert.ok(plate.includes(recipe.title) || plate.includes("start frame"));
      if (presetActionsFor(card.id).length) assert.match(motion, /PRIMARY ACTION:/);
    }
    assert.deepEqual(presetStartImage([{ kind: "character", id: "char1" }]), { kind: "character", id: "char1", role: "reference", segment: 1 });
  } finally {
    if (intro === undefined) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = intro;
  }
});
