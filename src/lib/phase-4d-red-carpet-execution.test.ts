import assert from "node:assert/strict";
import { copyFileSync, mkdirSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { bindCreativeQuote, confirmCreativeQuote, resetCreativeConfirmations } from "@/lib/creative-production-quote";
import {
  creativeProductionStatus,
  executeConfirmedCreativeProduction,
  motionFileHash,
  resetCreativeProductionRuns,
} from "@/lib/creative-production-execution";
import { planCreativeProduction } from "@/lib/motion-creative-production-plan";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { VERIFIED_COMMERCIAL_AUDIO, STANDARD_AUDIO_GAPS } from "@/lib/creative-reusable-audio";

const IMAGE = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
const MOTION = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const VOICE = STUDIO_NL_HC_ACTION_TARGETS.voice_generation;
const SFX = STUDIO_NL_HC_ACTION_TARGETS.sfx_generation;
const MUSIC = STUDIO_NL_HC_ACTION_TARGETS.music_generation;

function quoteFor(presetId: string, hcParts: Array<{ action: "image_generation" | "motion_render_5s_720p_turbo" | "voice_generation" | "sfx_generation" | "music_generation"; count: number; hcEach: number }>) {
  return bindCreativeQuote({ presetId, operations: hcParts });
}

describe("phase 4d red carpet execution", () => {
  it("runs a confirmed quote through the orchestrator and writes a playable file", () => {
    resetCreativeConfirmations();
    resetCreativeProductionRuns();
    const portrait = planCreativeProduction({
      presetId: "red_carpet_moment",
      fixtureId: "portrait",
      personalizedName: true,
    });
    assert.equal(portrait.simpler.estimatedHc + VOICE, IMAGE + MOTION + VOICE);
    const quote = quoteFor("red_carpet_moment", [
      { action: "image_generation", count: 1, hcEach: IMAGE },
      { action: "motion_render_5s_720p_turbo", count: 1, hcEach: MOTION },
      { action: "voice_generation", count: 1, hcEach: VOICE },
    ]);
    const confirmation = confirmCreativeQuote({
      quote,
      currentHash: quote.operationsHash,
      walletBalance: 500,
      idempotencyKey: "red-carpet-main",
    });
    const dir = mkdtempSync(join(tmpdir(), "hc-red-carpet-"));
    const run = executeConfirmedCreativeProduction({
      confirmation,
      quote,
      idempotencyKey: "red-carpet-main",
      outputDir: dir,
      identityAssetId: "portrait-sergio",
      name: "Sergio",
      reuseSounds: true,
    });
    assert.equal(run.status, "ready");
    assert.equal(run.providerCalls, 0);
    assert.equal(run.hcConsumed, 0);
    assert.equal(run.walletReservations, 0);
    assert.equal(run.orchestratorInvoked, true);
    assert.equal(run.lipsyncSent, false);
    assert.equal(run.imageRequest?.model, "gpt-image-2.6-sunburst");
    assert.match(String(run.imageRequest?.prompt), /portrait-sergio/);
    assert.equal(run.motionRequest?.images.length, 1);
    assert.match(run.motionRequest?.images[0] ?? "", /^fixture:\/\/derived:/);
    assert.notEqual(run.motionRequest?.images[0], "fixture://portrait-sergio");
    assert.match(run.motionRequest?.prompt ?? "", /Canonical action/);
    assert.equal(run.motionRequest?.audio, false);
    assert.equal(run.motionRequest?.model, "viduq3-turbo");
    assert.equal(run.motionRequest?.resolution, "1080p");
    assert.equal(run.motionRequest?.is_rec, false);
    assert.equal(run.motionRequest?.off_peak, false);
    assert.match(run.voiceRequest?.text ?? "", /Sergio/);
    assert.equal(run.voiceRequest?.language_code, "nl");
    assert.equal(run.financial.capturedHc, IMAGE + MOTION + VOICE);
    assert.equal(run.financial.releasedHc, 0);
    const version = run.versions[0];
    assert.ok(version);
    assert.ok(version.durationSeconds > 4 && version.durationSeconds < 6);
    assert.equal(version.channels, 2);
    assert.equal(version.testMedia, true);
    const again = executeConfirmedCreativeProduction({
      confirmation,
      quote,
      idempotencyKey: "red-carpet-main",
      outputDir: dir,
      identityAssetId: "portrait-sergio",
      name: "Sergio",
    });
    assert.equal(again.activeVersionId, version.versionId);
    assert.equal(creativeProductionStatus("red-carpet-main")?.versions.length, 1);

    const motionHash = motionFileHash(run.motionAssetId!);
    const nameQuote = quoteFor("red_carpet_moment", [{ action: "voice_generation", count: 1, hcEach: VOICE }]);
    const nameConfirm = confirmCreativeQuote({
      quote: nameQuote,
      currentHash: nameQuote.operationsHash,
      walletBalance: 500,
      idempotencyKey: "red-carpet-name",
    });
    const renamed = executeConfirmedCreativeProduction({
      confirmation: nameConfirm,
      quote: nameQuote,
      idempotencyKey: "red-carpet-name",
      outputDir: dir,
      identityAssetId: "portrait-sergio",
      name: "Sergio",
      change: "name",
      previousMotionPath: run.motionAssetId,
      reuseSounds: true,
    });
    assert.equal(renamed.imageRequest, null);
    assert.equal(renamed.motionRequest, null);
    assert.equal(renamed.financial.capturedHc, VOICE);
    assert.equal(motionFileHash(run.motionAssetId!), motionHash);
    assert.notEqual(renamed.activeVersionId, version.versionId);
    assert.equal(renamed.versions[0]?.channels, 2);

    const playbackDir = "/Users/sergioarrias/HomeCheffProjects/studio-2-prototype/fixtures";
    mkdirSync(playbackDir, { recursive: true });
    copyFileSync(version.outputPath, join(playbackDir, "red-carpet-v1.mp4"));
    copyFileSync(renamed.versions[0]!.outputPath, join(playbackDir, "red-carpet-v2.mp4"));
  });

  it("prices the red carpet scenarios from the catalog and keeps failures from publishing a version", () => {
    resetCreativeConfirmations();
    resetCreativeProductionRuns();
    const prepared = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "full_body" });
    assert.equal(prepared.simpler.estimatedHc, MOTION);
    const portrait = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "portrait" });
    assert.equal(portrait.simpler.estimatedHc, IMAGE + MOTION);
    const named = planCreativeProduction({ presetId: "red_carpet_moment", fixtureId: "portrait", personalizedName: true });
    assert.equal(named.complete?.estimatedHc, IMAGE + MOTION + VOICE);
    const withSounds = (named.complete?.estimatedHc ?? 0) + SFX + SFX;
    const withMusic = withSounds + MUSIC;
    assert.equal(withSounds, IMAGE + MOTION + VOICE + 22);
    assert.equal(withMusic, IMAGE + MOTION + VOICE + 22 + MUSIC);
    assert.equal(VERIFIED_COMMERCIAL_AUDIO.length, 0);
    assert.ok(STANDARD_AUDIO_GAPS.includes("camera shutter"));

    const quote = quoteFor("red_carpet_moment", [
      { action: "image_generation", count: 1, hcEach: IMAGE },
      { action: "motion_render_5s_720p_turbo", count: 1, hcEach: MOTION },
      { action: "voice_generation", count: 1, hcEach: VOICE },
    ]);
    const confirmation = confirmCreativeQuote({
      quote,
      currentHash: quote.operationsHash,
      walletBalance: 500,
      idempotencyKey: "montage-fail",
    });
    const failed = executeConfirmedCreativeProduction({
      confirmation,
      quote,
      idempotencyKey: "montage-fail",
      outputDir: mkdtempSync(join(tmpdir(), "hc-red-fail-")),
      identityAssetId: "portrait-sergio",
      name: "Sergio",
      failAt: "montage",
    });
    assert.equal(failed.status, "failed");
    assert.equal(failed.versions.length, 0);
    assert.equal(failed.financial.capturedHc, IMAGE + MOTION + VOICE);
    assert.equal(failed.financial.releasedHc, 0);
    assert.equal(failed.hcConsumed, 0);
  });
});
