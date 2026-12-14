import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAllMotionActionPresets, resolveMotionPresetIntent } from "@/lib/motion-action-presets";
import { listCreativeDirectionSeeds } from "@/lib/motion-creative-direction";
import { planCreativeProduction } from "@/lib/motion-creative-production-plan";
import { evaluateMotionPresetPipeline } from "@/lib/motion-preset-engine-orchestrator";
import { buildInputFixture } from "@/lib/motion-input-fixtures";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { buildBudgetedViduPrompt } from "@/lib/vidu-prompt-budget";
import { buildViduStartEndRequestBody } from "@/lib/vidu-start-end-request";
import { motionPresetCombinedPromptBlock } from "@/lib/motion-preset-engine-orchestrator";

const STILL = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
const MOTION = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const VOICE = STUDIO_NL_HC_ACTION_TARGETS.voice_generation;

describe("phase 4b creative planning", () => {
  it("gives every preset its own direction and keeps the canonical ids", () => {
    const presets = getAllMotionActionPresets();
    const seeds = new Set(listCreativeDirectionSeeds().map((row) => row.id));
    assert.equal(presets.length, seeds.size);
    for (const preset of presets) {
      assert.equal(seeds.has(preset.id), true, preset.id);
      assert.ok(preset.creativePlan);
      assert.ok(preset.promptTemplate.length > 80);
      assert.equal(/create a cinematic video|make the person move|perform a celebration/i.test(preset.promptTemplate), false);
      const snapshot = evaluateMotionPresetPipeline({
        presetId: preset.id,
        references: buildInputFixture("full_body").references,
        imageCount: 1,
        instantMode: "transition",
        transitionSeconds: 5,
      });
      const prompt = buildBudgetedViduPrompt({
        storyBlock: "Customer fixture.",
        motionBlock: motionPresetCombinedPromptBlock(snapshot),
      }).prompt;
      assert.equal(prompt.includes(preset.promptTemplate.slice(0, 40)), true, preset.id);
      assert.equal(prompt.includes("Perform preset action beat"), false);
    }
  });

  it("does not treat an unanalyzed portrait-fit upload as a failed face", () => {
    const fixture = buildInputFixture("unanalyzed_identity");
    const snapshot = evaluateMotionPresetPipeline({
      presetId: "podcast_clip",
      references: fixture.references,
      imageCount: 1,
      instantMode: "transition",
      transitionSeconds: 5,
    });
    assert.equal(snapshot.requirementEvaluation.canRender, true);
    assert.equal(snapshot.qualityValidation.blockRender, false);
    assert.equal(snapshot.visionPipeline.signalsReady, false);
  });

  it("still blocks a full-body action when the body has not been seen", () => {
    const fixture = buildInputFixture("unanalyzed_identity");
    const snapshot = evaluateMotionPresetPipeline({
      presetId: "penalty_kick",
      references: fixture.references,
      imageCount: 1,
      instantMode: "transition",
      transitionSeconds: 5,
    });
    assert.equal(snapshot.requirementEvaluation.missingRequirements.includes("full_body_visible"), true);
    assert.equal(snapshot.qualityValidation.blockRender, true);
    const plan = planCreativeProduction({ presetId: "penalty_kick", fixtureId: "unanalyzed_identity" });
    assert.equal(plan.preparationRequired, true);
    assert.match(plan.customerMessages.join(" "), /passende scène/);
    assert.equal(plan.simpler.estimatedHc, STILL * 2 + MOTION);
    assert.equal(plan.execute, false);
    assert.equal(plan.providerCalls, 0);
  });

  it("lets a full-body photograph start a penalty without two new plates", () => {
    const plan = planCreativeProduction({ presetId: "penalty_kick", fixtureId: "full_body" });
    assert.equal(plan.inputUsableAsStart, true);
    assert.equal(plan.preparationRequired, false);
    assert.equal(plan.simpler.estimatedHc, STILL + MOTION);
    assert.equal(plan.blocked, false);
  });

  it("prepares a scene for a red carpet portrait and keeps a full-body photo as the plate", () => {
    const portrait = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "portrait" });
    assert.equal(portrait.preparationRequired, true);
    assert.equal(portrait.simpler.estimatedHc, STILL + MOTION);
    const body = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "full_body" });
    assert.equal(body.inputUsableAsStart, true);
    assert.equal(body.simpler.estimatedHc, MOTION);
    const named = planCreativeProduction({
      presetId: "red_carpet_moment",
      fixtureId: "full_body",
      personalizedName: true,
      nameLineCount: 1,
    });
    assert.equal(named.simpler.estimatedHc, MOTION);
    assert.equal(named.complete?.estimatedHc, MOTION + VOICE);
    assert.equal(named.providerCalls, 0);
    assert.equal(named.walletReservations, 0);
  });

  it("prices scoring from the catalog and does not call it a celebration", () => {
    const portrait = planCreativeProduction({ presetId: "score_goal", fixtureId: "portrait" });
    assert.equal(portrait.simpler.estimatedHc, STILL * 4 + MOTION * 3);
    assert.equal(portrait.execute, false);
    assert.equal(getAllMotionActionPresets().find((row) => row.id === "score_goal")?.creativePlan?.executionReady, false);
    const ready = planCreativeProduction({ presetId: "score_goal", fixtureId: "stored_character" });
    assert.equal(ready.simpler.estimatedHc, STILL * 3 + MOTION * 3);
    assert.equal(resolveMotionPresetIntent("Laat mij een vrije trap nemen.").status, "matched");
    const kicked = planCreativeProduction({ presetId: "free_kick", fixtureId: "full_body" });
    assert.equal(kicked.simpler.estimatedHc, STILL * 2 + MOTION * 2);
  });

  it("asks who to use when several people are in the photo", () => {
    const plan = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "multiple_people" });
    assert.equal(plan.needsChoice, true);
    assert.equal(plan.blocked, true);
    assert.match(plan.customerMessages.join(" "), /meerdere personen/);
    assert.equal(plan.simpler.estimatedHc, 0);
  });

  it("rejects a landscape, a poor photo, and a television extraction", () => {
    const landscape = planCreativeProduction({ presetId: "goal_celebration", fixtureId: "landscape" });
    assert.equal(landscape.blocked, true);
    assert.match(landscape.customerMessages.join(" "), /gezicht/);
    const poor = planCreativeProduction({ presetId: "podcast_clip", fixtureId: "poor" });
    assert.equal(poor.blocked, true);
    const analyzed = evaluateMotionPresetPipeline({
      presetId: "podcast_clip",
      references: buildInputFixture("poor").references,
      imageCount: 1,
      instantMode: "transition",
      transitionSeconds: 5,
    });
    assert.equal(analyzed.qualityValidation.blockRender, true);
    const tv = planCreativeProduction({ presetId: "score_goal", fixtureId: "television" });
    assert.ok(tv.unsupported.includes("television_extraction"));
    assert.ok(tv.unsupported.includes("reference2video"));
  });

  it("does not turn a person and a stadium into start and end frames", () => {
    const plan = planCreativeProduction({ presetId: "goal_celebration", fixtureId: "character_environment" });
    assert.equal(plan.route, "blocked_missing_assets");
    assert.ok(plan.unsupported.includes("reference2video"));
    const product = planCreativeProduction({ presetId: "product_showcase", fixtureId: "product" });
    assert.equal(product.blocked, false);
    assert.equal(product.simpler.estimatedHc, MOTION);
    const presenter = planCreativeProduction({ presetId: "product_showcase", fixtureId: "character_product" });
    assert.ok(presenter.unsupported.includes("reference2video"));
  });

  it("keeps supporting people out of the main identity line", () => {
    const preset = getAllMotionActionPresets().find((row) => row.id === "red_carpet_moment");
    assert.ok(preset?.creativePlan?.supportingCast.some((row) => row.role === "EXTRA"));
    assert.match(preset!.promptTemplate, /Photographers/);
    assert.match(preset!.negativePrompt, /main face/);
    const body = buildViduStartEndRequestBody({
      model: "viduq2-turbo",
      startImageUrl: "fixture://identity",
      endImageUrl: "fixture://identity",
      prompt: `Canonical action: ${preset!.promptTemplate}`,
      duration: 5,
      resolution: "720p",
    });
    assert.equal("negative_prompt" in body, false);
    assert.equal(body.audio, false);
  });
});
