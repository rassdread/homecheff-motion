import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";
import { dialogueIntelligibility } from "@/lib/studio-2-audio-intelligibility";
import { lipsyncMouthMoved } from "@/lib/studio-2-customer-direction";
import {
  applyRestoration,
  classifyLowerBody,
  clothingAcrossFrames,
  clothingContinuity,
  clothingReview,
  freezeProduction,
  mayOrderMotion,
  missingPayloadReferences,
  paidGenerationAllowed,
  type Rgb,
} from "@/lib/studio-2-character-preservation";
import { productPresentationFraming } from "@/lib/studio-2-customer-direction";

const MEDIA = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";

function pixels(file: string, box: [number, number, number, number]): Rgb[] {
  const raw = execFileSync("python3", ["scripts/sample-lower-body.py", file, ...box.map(String)], {
    encoding: "utf8",
    maxBuffer: 8_000_000,
  });
  return JSON.parse(raw) as Rgb[];
}

test("Sergio's jeans for this production are dark blue, and one opening frame is not enough", () => {
  const solo = classifyLowerBody(pixels(`${MEDIA}/phase4f9/sergio-garden-plate.png`, [0.4, 0.64, 0.64, 0.96]));
  assert.equal(solo.trousers, "grey");
  assert.equal(clothingReview({ trousers: "blue", sole: "dark" }, solo), "REJECTED");
  assert.equal(clothingAcrossFrames(["blue"], "blue"), "NEEDS_REVIEW");
  assert.equal(clothingAcrossFrames(["blue", "blue", "grey"], "blue"), "REJECTED");
  assert.equal(clothingAcrossFrames(["blue", "blue", "blue"], "blue"), "PASS");
  assert.equal(clothingContinuity({ stage: "plate", frames: ["blue", "blue", "blue"], locked: "blue" }), "NEEDS_REVIEW");
  assert.equal(clothingContinuity({ stage: "motion", frames: ["blue", "blue", "grey"], locked: "blue" }), "REJECTED");
  assert.equal(clothingContinuity({ stage: "export", frames: ["blue", "blue", "blue"], locked: "blue" }), "PASS");
  assert.equal(mayOrderMotion("REJECTED"), false);
  const cutOff = productPresentationFraming({
    frameWidth: 1080,
    frameHeight: 1620,
    product: { x: 80, y: 0, width: 700, height: 400 },
    hands: { x: 120, y: 360, width: 500, height: 180 },
  });
  assert.equal(cutOff.passed, false);
  const clear = productPresentationFraming({
    frameWidth: 1080,
    frameHeight: 1620,
    product: { x: 180, y: 280, width: 700, height: 520 },
    hands: { x: 140, y: 700, width: 780, height: 220 },
  });
  assert.equal(clear.passed, true);
});

test("a missing clothing file blocks the paid call", () => {
  const missing = missingPayloadReferences({ required: ["face", "body", "clothing"], attached: ["face", "body"] });
  assert.deepEqual(missing, ["clothing"]);
  assert.equal(paidGenerationAllowed(missing), false);
  const source = { characterId: "sergio", references: { trousers: "grey-jeans" as const } };
  const frozen = freezeProduction({
    productionId: "tuin",
    lockedAt: "2026-12-17",
    characters: [source],
  });
  source.references = { trousers: "blue-jeans" };
  assert.equal(frozen.characters[0].references.trousers, "grey-jeans");
});

test("studio and provider failures are not billed again", () => {
  const studio = applyRestoration({ kind: "STUDIO_PRODUCTION_ERROR", reservedHc: 40, repairUsd: 0.31, alreadyRetried: false });
  assert.equal(studio.customerCaptured, 0);
  assert.equal(studio.released, 40);
  assert.equal(studio.retries, 1);
  const second = applyRestoration({ kind: "STUDIO_PRODUCTION_ERROR", reservedHc: 40, repairUsd: 0.31, alreadyRetried: true });
  assert.equal(second.retries, 0);
  const change = applyRestoration({ kind: "CUSTOMER_CREATIVE_CHANGE", reservedHc: 40, repairUsd: 0.31, alreadyRetried: false });
  assert.equal(change.customerCaptured, 40);
  assert.equal(change.released, 0);
});

function meanDb(file: string): number {
  const result = spawnSync("ffmpeg", ["-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
  const line = `${result.stderr}\n${result.stdout}`.split("\n").find((row) => row.includes("mean_volume"));
  return Number(line?.split("mean_volume:")[1]?.replace("dB", ""));
}

test("the quiet line and the closed mouth are read from the measured signals", () => {
  const surprise = meanDb(`${MEDIA}/phase4f9/audio/cheff-surprise.mp3`);
  const punch = meanDb(`${MEDIA}/phase4f4j/cheff-audio.mp3`);
  const levels = dialogueIntelligibility([
    { id: "surprise", lufs: surprise },
    { id: "punch", lufs: punch },
  ]);
  assert.ok(surprise < punch - 6);
  assert.deepEqual(levels.quiet, ["surprise"]);
  assert.equal(lipsyncMouthMoved({ mouthDifference: 6.25, stableDifference: 6.22 }), false);
  assert.equal(lipsyncMouthMoved({ mouthDifference: 22, stableDifference: 0.9 }), true);
});
