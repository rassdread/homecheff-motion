import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FORBIDDEN_TRAINING_LINE,
  SERGIO_DUTCH_TRAINING_SCRIPT,
  TRAINING_MAX_SECONDS,
  TRAINING_MIN_SECONDS,
  estimateTrainingSeconds,
  missingPhoneticCoverage,
  trainingScriptContainsPunchline,
} from "@/lib/comedy-sergio-dutch-script";

describe("Sergio Dutch training script", () => {
  it("keeps the comedy line out of the training text", () => {
    assert.equal(trainingScriptContainsPunchline(SERGIO_DUTCH_TRAINING_SCRIPT), false);
    assert.equal(trainingScriptContainsPunchline(FORBIDDEN_TRAINING_LINE), true);
  });

  it("lands in the published one-to-two-minute band", () => {
    const seconds = estimateTrainingSeconds(SERGIO_DUTCH_TRAINING_SCRIPT);
    assert.ok(seconds >= TRAINING_MIN_SECONDS);
    assert.ok(seconds <= TRAINING_MAX_SECONDS);
  });

  it("covers the phonetic groups used for this recording", () => {
    assert.deepEqual(missingPhoneticCoverage(SERGIO_DUTCH_TRAINING_SCRIPT), []);
  });
});
