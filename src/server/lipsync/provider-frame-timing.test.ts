import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateFrameCountFromDuration,
  lipsyncFrameContractMatches,
  lipsyncNormalizeFilter,
  mapCompositionTime,
  providerSlotCount,
  providerVideoNeedsNormalization,
} from "./provider-frame-timing";

test("the rejected garden file has 58 pictures on a 61-slot track", () => {
  assert.equal(providerSlotCount(31232, 512), 61);
  assert.equal(estimateFrameCountFromDuration(2.416667, 24), 59);
  assert.equal(estimateFrameCountFromDuration(2.4, 25), 60);
});

test("a clean constant file is not re-encoded", () => {
  assert.equal(providerVideoNeedsNormalization({
    codedFrames: 60,
    providerSlots: 60,
    fps: 25,
    durationSeconds: 2.4,
    firstPtsSeconds: 0,
    lastPtsSeconds: 2.36,
    constantFrameRate: true,
    pixelFormat: "yuv420p",
    colorRange: "tv",
    hasAudio: false,
    hasEditList: false,
    hasCompositionOffsets: false,
    gaps: [],
  }), false);
});

test("the garden clock is normalized with the existing fps and setpts filters", () => {
  assert.equal(providerVideoNeedsNormalization({
    codedFrames: 58,
    providerSlots: 61,
    fps: 24,
    durationSeconds: 2.416667,
    firstPtsSeconds: 0,
    lastPtsSeconds: 2.5,
    constantFrameRate: false,
    pixelFormat: "yuvj420p",
    colorRange: "pc",
    hasAudio: false,
    hasEditList: true,
    hasCompositionOffsets: true,
    gaps: [{ afterSeconds: 2.375, seconds: 0.125 }],
  }), true);
  const filter = lipsyncNormalizeFilter({ sourceFps: 24, targetFps: 25, targetSeconds: 2.4, width: 782, height: 1174 });
  assert.match(filter, /setpts=N\/\(24\*TB\),fps=25,trim=duration=2\.4/);
  assert.equal(filter.includes("minterpolate"), false);
});

test("a cue after the empty slots moves back and a trimmed cue drops", () => {
  const gaps = [{ afterSeconds: 2.375, seconds: 0.125 }];
  assert.equal(mapCompositionTime(1, gaps, 2.4), 1);
  assert.equal(mapCompositionTime(2.5, gaps, 2.4), 2.375);
  assert.equal(mapCompositionTime(2.7, gaps, 2.4), null);
});

test("boxes are sent only when every frame count agrees", () => {
  assert.equal(lipsyncFrameContractMatches({
    decodedFrames: 60,
    metadataFrames: 60,
    providerSlots: 60,
    boxCount: 60,
    estimateFrames: 60,
  }), true);
  assert.equal(lipsyncFrameContractMatches({
    decodedFrames: 58,
    metadataFrames: 58,
    providerSlots: 61,
    boxCount: 58,
    estimateFrames: 59,
  }), false);
});
