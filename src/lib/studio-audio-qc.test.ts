import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dialogueReplacementKeepsBed, replaceDialogueKeepingLayers } from "./studio-audio-layers";
import { audioQcBlocksAutomaticPass, commercialSentenceQc, finalMp4AudioQc, musicContinuityQc } from "./studio-audio-qc";
import { HOMECHEFF_BRAND_VOICE_ID } from "./studio-homecheff-brand-voice";

describe("audio continuity and commercial completeness", () => {
  it("keeps music and effects when one dialogue layer is replaced", () => {
    const before = {
      dialogue: "old-dialogue",
      character: "denzel",
      narration: null,
      commercial: "emma-old",
      music: "reggae-bed",
      sfx: "garden-sfx",
      ambience: "room",
      master: "old-master",
    };
    const after = replaceDialogueKeepingLayers({
      changedLayer: "character",
      nextStem: "denzel-e",
      layers: before,
    });
    assert.equal(after.character, "denzel-e");
    assert.equal(dialogueReplacementKeepsBed(before, after), true);
    assert.equal(after.master, null);
  });

  it("fails a music dropout and does not pass an unmeasured timeline", () => {
    const missing = musicContinuityQc({});
    assert.equal(missing.verdict, "NEEDS_REVIEW");
    const dropout = musicContinuityQc({
      expectedMusicWindows: [{ start: 0, end: 2 }],
      samples: [
        { time: 0.2, db: -18 },
        { time: 0.6, db: -19 },
        { time: 1.0, db: -62 },
        { time: 1.4, db: -18 },
      ],
    });
    assert.equal(dropout.verdict, "FAIL");
  });

  it("does not accept a Studio sentence as proof of a missing product sentence", () => {
    const findings = commercialSentenceQc({
      sentences: [
        {
          role: "product",
          expected: "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!",
          heard: null,
          voiceId: HOMECHEFF_BRAND_VOICE_ID,
          expectedVoiceId: HOMECHEFF_BRAND_VOICE_ID,
        },
        {
          role: "studio",
          expected: "En deze video? Die maak je zelf met HomeCheff Studio.",
          heard: "En deze video? Die maak je zelf met HomeCheff Studio.",
          voiceId: HOMECHEFF_BRAND_VOICE_ID,
          expectedVoiceId: HOMECHEFF_BRAND_VOICE_ID,
        },
      ],
    });
    assert.equal(findings.some((item) => item.id === "STUDIO_SENTENCE_NOT_ENOUGH" && item.verdict === "FAIL"), true);
    assert.equal(findings.some((item) => item.id === "COMMERCIAL_PRODUCT" && item.verdict === "FAIL"), true);
    assert.equal(audioQcBlocksAutomaticPass(findings), true);
  });

  it("refuses a final pass when the MP4 itself was not measured", () => {
    const finding = finalMp4AudioQc({ measuredExport: false });
    assert.equal(finding.verdict, "NEEDS_REVIEW");
  });
});
