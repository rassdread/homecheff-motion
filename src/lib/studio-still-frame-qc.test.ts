import assert from "node:assert/strict";
import test from "node:test";
import { evaluateStillFrame, selectBestStillFrame, stillFrameAutoPassAllowed } from "./studio-still-frame-qc";

const openPose = {
  timeSeconds: 33.75,
  blurScore: 180,
  motionBlur: false,
  eyesClosed: false,
  eyesHalfClosed: false,
  blink: false,
  unnaturalMouth: false,
  grimace: false,
  unfavorableExpression: false,
  confidence: 0.94,
};

test("a blink frame with closed eyes fails still-frame QC", () => {
  const result = evaluateStillFrame({
    ...openPose,
    timeSeconds: 33.9,
    eyesClosed: true,
    blink: true,
  });
  assert.equal(result.verdict, "FAIL");
  assert.equal(result.autoApproved, false);
  assert.ok(result.reasons.includes("closed-eyes"));
  assert.ok(result.reasons.includes("blink"));
});

test("nearby open-eye frames beat a later blink", () => {
  const selection = selectBestStillFrame([
    { ...openPose, timeSeconds: 33.7 },
    openPose,
    { ...openPose, timeSeconds: 33.9, eyesClosed: true, blink: true, confidence: 0.9 },
  ]);
  assert.notEqual(selection.selected?.timeSeconds, 33.9);
  assert.equal(selection.selected?.verdict, "PASS");
  assert.equal(selection.verdict, "PASS");
  assert.equal(stillFrameAutoPassAllowed(selection), true);
});

test("uncertain eye measurements never become an automatic pass", () => {
  const selection = selectBestStillFrame([
    {
      timeSeconds: 12.0,
      blurScore: 160,
      motionBlur: false,
    },
  ]);
  assert.equal(selection.verdict, "NEEDS_REVIEW");
  assert.equal(selection.autoApproved, false);
  assert.equal(stillFrameAutoPassAllowed(selection), false);
});
