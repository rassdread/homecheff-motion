import assert from "node:assert/strict";
import test from "node:test";
import { CHEFF_FACE_BOX, offlineSpeakerPlans, planUsesOnly, RASTA_FACE_BOX } from "./offline-speaker-plan";

test("offline speaker plans stay on the measured face and are not submitted", () => {
  const plans = offlineSpeakerPlans();
  assert.equal(plans.cheffOnly.submitted, false);
  assert.equal(plans.cheffOnly.model, "sync-3");
  assert.equal(plans.cheffOnly.options.active_speaker_detection.auto_detect, false);
  assert.equal(plans.cheffOnly.options.active_speaker_detection.bounding_boxes.length, 193);
  assert.equal(planUsesOnly(plans.cheffOnly, CHEFF_FACE_BOX), true);
  assert.equal(planUsesOnly(plans.rastaOnly, RASTA_FACE_BOX), true);
  assert.equal(plans.cheffOnly.endpoint, "https://api.sync.so/v2/generate");
  assert.equal(JSON.stringify(plans).includes("replicate.delivery"), false);
  assert.equal(plans.bothAtOnce.length, 2);
  assert.equal(plans.cheffThenRasta[0]?.options.active_speaker_detection.bounding_boxes[90]?.[0], CHEFF_FACE_BOX[0]);
  assert.equal(plans.cheffThenRasta[0]?.options.active_speaker_detection.bounding_boxes[20], null);
});
