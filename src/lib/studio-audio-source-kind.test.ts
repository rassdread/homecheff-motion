import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canUseAsInstrumentalBed,
  classifyAudioSource,
  detectRepeatedDialogue,
  detectUnwantedCommercialOverlap,
  mixedVideoCannotBeInstrumentalBed,
  recognizedCommercialDoesNotClearOverlap,
  rmsAloneCannotClassifyInstrumental,
} from "./studio-audio-source-kind";

describe("audio source classification before mixing", () => {
  it("refuses to treat RMS alone as proof of instrumental music", () => {
    assert.equal(rmsAloneCannotClassifyInstrumental({ rmsDb: -18 }), true);
    const classified = classifyAudioSource({ rmsDb: -18, productionRole: undefined, transcript: null });
    assert.equal(classified.kind, "UNKNOWN");
    assert.equal(classified.verdict, "NEEDS_REVIEW");
  });

  it("never accepts a mixed video soundtrack as an instrumental bed", () => {
    const classified = mixedVideoCannotBeInstrumentalBed({
      path: "story-mix.mp4",
      rmsDb: -16,
      transcript: "[MUZIEK]",
      speechDetected: false,
    });
    assert.equal(classified.kind, "MIXED_AUDIO");
    assert.equal(canUseAsInstrumentalBed(classified), false);
  });

  it("rejects a supposed music bed that still contains character dialogue", () => {
    const classified = classifyAudioSource({
      productionRole: "music",
      transcript: "Kom, loop maar mee. Dus als ik er ook zo'n strikje om doe?",
      speechDetected: true,
      comparedDialogueHits: 2,
      repeatedSpeechHits: 3,
    });
    assert.equal(classified.verdict, "FAIL");
    assert.equal(canUseAsInstrumentalBed(classified), false);
  });

  it("accepts a checked instrumental source and keeps uncertainty from automatic approval", () => {
    const clean = classifyAudioSource({
      productionRole: "music",
      declaredKind: "MUSIC_INSTRUMENTAL",
      metadataInstrumental: true,
      transcript: "[MUZIEK]",
      speechDetected: false,
      comparedDialogueHits: 0,
    });
    assert.equal(clean.kind, "MUSIC_INSTRUMENTAL");
    assert.equal(canUseAsInstrumentalBed(clean), true);
    const unsure = classifyAudioSource({
      productionRole: "music",
      rmsDb: -22,
    });
    assert.notEqual(unsure.verdict, "PASS");
  });

  it("fails repeated story dialogue and overlap during Emma commercials", () => {
    const repeats = detectRepeatedDialogue([
      { phrase: "Kom, loop maar mee.", time: 40.2, confidence: 0.81 },
      { phrase: "Dus als ik er ook zo'n strikje om doe?", time: 45.1, confidence: 0.74 },
    ]);
    assert.equal(repeats.verdict, "FAIL");
    assert.equal(repeats.count, 2);
    const overlap = detectUnwantedCommercialOverlap([
      { start: 36.36, end: 40.0, emmaSpeaking: true, otherDialogueDetected: true },
    ]);
    assert.equal(overlap.verdict, "FAIL");
    assert.equal(recognizedCommercialDoesNotClearOverlap({ commercialRecognized: true, overlapCount: 1 }), "FAIL");
  });
});
