import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { assessPresetAudio, listPresetAudioAssessments } from "@/lib/creative-audio-plan";
import { planScenePreparation, reviewTelevisionCrop } from "@/lib/creative-scene-preparation";
import {
  bindCreativeQuote,
  confirmCreativeQuote,
  hashCreativeOperations,
  removeDraftSlot,
  replaceDraftSlot,
  resetCreativeConfirmations,
  restoreCreativeDraft,
  selectiveRerenderScope,
} from "@/lib/creative-production-quote";
import { planCreativeTiming, renderLocalOverlapFixture } from "@/lib/creative-production-timing";
import { getAllMotionActionPresets, getMotionActionPreset } from "@/lib/motion-action-presets";
import { planCreativeProduction } from "@/lib/motion-creative-production-plan";
import { listPresetInputConfigurations, resolvePresetInputConfiguration } from "@/lib/motion-preset-input-config";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

const STILL = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
const MOTION = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const VOICE = STUDIO_NL_HC_ACTION_TARGETS.voice_generation;

describe("phase 4c preset inputs and guarded execution", () => {
  it("gives every creative preset its own input configuration", () => {
    const rows = listPresetInputConfigurations();
    const presets = getAllMotionActionPresets();
    assert.equal(rows.length, presets.length);
    assert.equal(new Set(rows.map((row) => row.presetId)).size, rows.length);
    for (const row of rows) {
      assert.ok(row.minimumCustomerInputs.length >= 1);
      assert.ok(row.photoGuidanceNl.length > 10);
      assert.ok(row.slots.some((slot) => slot.required));
      assert.equal(row.slots.some((slot) => slot.role === "START_FRAME"), false);
    }
    const portrait = rows.filter((row) => row.minimumProductionInputs.includes("BODY_REFERENCE"));
    const selfieOnly = rows.filter((row) => !row.minimumProductionInputs.includes("BODY_REFERENCE") && row.slots.some((slot) => slot.role === "PRIMARY_CHARACTER" && slot.required));
    assert.ok(portrait.length > 0);
    assert.ok(selfieOnly.length > 0);
  });

  it("keeps football experiences and the red carpet on different inputs", () => {
    const score = resolvePresetInputConfiguration(getMotionActionPreset("score_goal")!);
    const celebrate = resolvePresetInputConfiguration(getMotionActionPreset("goal_celebration")!);
    const penalty = resolvePresetInputConfiguration(getMotionActionPreset("penalty_kick")!);
    const kick = resolvePresetInputConfiguration(getMotionActionPreset("free_kick")!);
    const carpet = resolvePresetInputConfiguration(getMotionActionPreset("red_carpet_moment")!);
    for (const row of [score, celebrate, penalty, kick, carpet]) {
      assert.ok(row.slots.some((slot) => slot.id === "primary" && slot.required));
      assert.ok(row.slots.some((slot) => slot.id === "place" && slot.required === false));
    }
    assert.ok(score.slots.some((slot) => slot.id === "name"));
    assert.equal(celebrate.slots.some((slot) => slot.id === "name"), false);
    assert.match(carpet.photoGuidanceNl, /top tot teen/);
    assert.match(score.intendedResult, /doel/);
    assert.doesNotMatch(celebrate.intendedResult, /schiet zelf/);
  });

  it("prepares one plate from a person and a place without reference-to-video", () => {
    const plan = planScenePreparation({
      identityAssetId: "photo-sergio",
      environmentAssetId: "stadium-photo",
      clothingAssetId: "shirt",
    });
    assert.equal(plan.route, "prepare_then_img2video");
    assert.equal(plan.directReference2Video, false);
    assert.equal(plan.accountVerified, false);
    assert.equal(plan.stillOperations, 1);
    assert.equal(plan.derived?.replacesIdentity, false);
    assert.deepEqual(plan.derived?.derivedFrom, ["photo-sergio", "stadium-photo", "shirt"]);
    assert.notEqual(plan.motionImageAssetId, "stadium-photo");
    const direct = planCreativeProduction({ presetId: "goal_celebration", fixtureId: "character_environment" });
    assert.equal(direct.route, "blocked_missing_assets");
  });

  it("accepts a manual television crop and refuses automatic extraction", () => {
    const missing = reviewTelevisionCrop(null);
    assert.equal(missing.automaticDetection, false);
    assert.equal(missing.status, "needs_manual_crop");
    const crop = reviewTelevisionCrop({ x: 0.1, y: 0.1, width: 0.7, height: 0.6 });
    assert.equal(crop.status, "environment_reference");
    const tiny = reviewTelevisionCrop({ x: 0, y: 0, width: 0.05, height: 0.05 });
    assert.match(tiny.message, /andere foto/);
    const tv = planCreativeProduction({ presetId: "score_goal", fixtureId: "television" });
    assert.ok(tv.unsupported.includes("television_extraction"));
  });

  it("offers sound without charging it by default", () => {
    const rows = listPresetAudioAssessments();
    assert.equal(rows.length, getAllMotionActionPresets().length);
    assert.equal(rows.every((row) => row.paidByDefault === false), true);
    const named = assessPresetAudio(getMotionActionPreset("red_carpet_moment")!);
    assert.ok(named.benefitsFrom.includes("personalized_name"));
    assert.ok(named.benefitsFrom.includes("ambience"));
    const offered = rows.filter((row) => row.defaultBehavior === "offer");
    assert.ok(offered.length > 11);
  });

  it("prices the red carpet from the catalog and keeps the quote bound", () => {
    resetCreativeConfirmations();
    const portrait = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "portrait" });
    assert.equal(portrait.simpler.estimatedHc, STILL + MOTION);
    const named = planCreativeProduction({
      presetId: "red_carpet_moment",
      fixtureId: "portrait",
      personalizedName: true,
      nameLineCount: 1,
    });
    assert.equal(named.complete?.estimatedHc, STILL + MOTION + VOICE);
    const quote = bindCreativeQuote({
      presetId: "red_carpet_moment",
      operations: named.complete!.operations,
    });
    assert.equal(quote.execute, false);
    assert.equal(quote.hc, STILL + MOTION + VOICE);
    const low = confirmCreativeQuote({
      quote,
      currentHash: quote.operationsHash,
      walletBalance: 10,
      idempotencyKey: "low",
    });
    assert.equal(low.status, "rejected_balance");
    assert.equal(low.hcConsumed, 0);
    const changed = confirmCreativeQuote({
      quote,
      currentHash: hashCreativeOperations([]),
      walletBalance: 500,
      idempotencyKey: "changed",
    });
    assert.equal(changed.status, "rejected_quote_changed");
    const ok = confirmCreativeQuote({
      quote,
      currentHash: quote.operationsHash,
      walletBalance: 500,
      idempotencyKey: "once",
    });
    assert.equal(ok.status, "authorized_mock");
    assert.equal(ok.providerCalls, 0);
    assert.equal(ok.walletReservations, 0);
    assert.equal(ok.scriptRequired, false);
    const again = confirmCreativeQuote({
      quote,
      currentHash: quote.operationsHash,
      walletBalance: 500,
      idempotencyKey: "once",
    });
    assert.equal(again.status, "duplicate");
    assert.equal(again.versionId, ok.versionId);
    const failed = confirmCreativeQuote({
      quote,
      currentHash: quote.operationsHash,
      walletBalance: 500,
      idempotencyKey: "motion-fail",
      failAt: "motion",
    });
    assert.equal(failed.status, "failed_step");
    assert.equal(failed.failedAt, "motion");
    assert.equal(failed.versionId, null);
  });

  it("keeps a replaced upload and restores a draft", () => {
    const draft = {
      presetId: "red_carpet_moment",
      prompt: "Loop over de loper",
      name: "Sergio",
      slots: [
        { slotId: "primary", role: "PRIMARY_CHARACTER", assetId: "selfie" },
        { slotId: "place", role: "ENVIRONMENT_REFERENCE", assetId: "carpet" },
      ],
    };
    const replaced = replaceDraftSlot(draft, { slotId: "place", role: "ENVIRONMENT_REFERENCE", assetId: "night" });
    assert.equal(replaced.slots.find((slot) => slot.slotId === "primary")?.assetId, "selfie");
    assert.equal(replaced.prompt, draft.prompt);
    const removed = removeDraftSlot(replaced, "place");
    assert.equal(removed.slots.length, 1);
    const restored = restoreCreativeDraft(JSON.stringify(removed));
    assert.equal(restored.name, "Sergio");
    assert.equal(restored.slots[0]?.assetId, "selfie");
  });

  it("changes only the dependent work", () => {
    const name = selectiveRerenderScope("name");
    assert.equal(name.regeneratesMotion, false);
    assert.ok(name.rerun.includes("voice"));
    const place = selectiveRerenderScope("background");
    assert.equal(place.regeneratesMotion, true);
    assert.ok(place.preserve.includes("voice"));
    const card = selectiveRerenderScope("end_card");
    assert.deepEqual(card.rerun, ["local-edit"]);
  });

  it("calculates timing from the clip and the spoken length", () => {
    const spoken = planCreativeTiming({ durationSeconds: 5, segments: 1, spokenSeconds: 1.2, nextHasSpeech: true });
    assert.equal(spoken.customerConfiguresMilliseconds, false);
    assert.equal(spoken.transition, "j-cut");
    assert.equal(spoken.audioLeadSeconds, 0.25);
    assert.equal(spoken.lCutExecutedInPlanner, false);
    const quiet = planCreativeTiming({ durationSeconds: 5, segments: 3, previousHasSpeech: true });
    assert.equal(quiet.transition, "l-cut");
    assert.equal(quiet.lCutExecutedInPlanner, false);
  });

  it("renders a local overlap without a 600 second audio track", () => {
    const dir = mkdtempSync(join(tmpdir(), "hc-overlap-"));
    try {
      const jcut = renderLocalOverlapFixture(dir, "j-cut");
      assert.ok(jcut.durationSeconds > 3.5 && jcut.durationSeconds < 4.5);
      assert.equal(jcut.channels, 2);
      const lcut = renderLocalOverlapFixture(dir, "l-cut");
      assert.ok(lcut.durationSeconds > 3.5 && lcut.durationSeconds < 4.5);
      assert.equal(lcut.channels, 2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
