import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dialogueReplacementKeepsBed, replaceDialogueKeepingLayers } from "./studio-audio-layers";
import {
  commercialChangeRestartsMusic,
  createContinuousMusicBed,
  dialogueChangeMovesMusicPlayhead,
  musicPlayheadAt,
  replaceTimelineLayer,
  retimeTimelineForDuration,
  STUDIO_MIX_SAMPLE_RATE,
} from "./studio-audio-timeline";
import {
  audioQcBlocksAutomaticPass,
  commercialSentenceQc,
  commercialOverlapQc,
  commercialTextSpeechQc,
  doubleMusicQc,
  finalMp4AudioQc,
  mixSeamQc,
  mixedSourceAsMusicQc,
  musicContinuityQc,
  musicDiscontinuityQc,
  musicPlayheadQc,
  musicRestartQc,
  suddenVolumeChangeQc,
} from "./studio-audio-qc";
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

  it("detects splice holes, volume jumps, restarts and mix seams that loudness-only QC missed", () => {
    const holes = musicDiscontinuityQc({
      spliceTimes: [5.75, 31.75],
      samples: [
        { time: 5.73, db: -18 },
        { time: 5.75, db: -53 },
        { time: 5.77, db: -20 },
        { time: 31.75, db: -49 },
      ],
    });
    assert.equal(holes.verdict, "FAIL");
    const jump = suddenVolumeChangeQc({
      samples: [
        { time: 31.70, db: -20 },
        { time: 31.75, db: -49 },
        { time: 31.80, db: -16 },
      ],
    });
    assert.equal(jump.verdict, "FAIL");
    const restart = musicRestartQc({
      fingerprints: [
        { time: 31.6, rmsDb: -20, flux: 0.08 },
        { time: 31.75, rmsDb: -18, flux: 0.62 },
      ],
    });
    assert.equal(restart.verdict, "FAIL");
    const seam = mixSeamQc({
      seamTimes: [31.75],
      samples: [
        { time: 31.65, db: -20 },
        { time: 31.75, db: -49.6 },
        { time: 31.85, db: -16 },
      ],
    });
    assert.equal(seam.verdict, "FAIL");
    const playhead = musicPlayheadQc({
      fingerprints: [{ time: 12, rmsDb: -16, flux: 0.1, playheadSeconds: 4.2, expectedPlayheadSeconds: 12.0 }],
    });
    assert.equal(playhead.verdict, "FAIL");
    const doubled = doubleMusicQc({ musicBandDb: -12, expectedMusicBandDb: -19 });
    assert.equal(doubled.verdict, "FAIL");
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

  it("fails when the general marketplace commercial is missing or the studio card text differs", () => {
    const missing = commercialSentenceQc({
      sentences: [
        {
          role: "marketplace",
          expected: "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff!",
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
    assert.equal(missing.some((item) => item.id === "MARKETPLACE_COMMERCIAL_MISSING" && item.verdict === "FAIL"), true);
    const mismatch = commercialTextSpeechQc({
      expected: "En deze video? Die maak je zelf met HomeCheff Studio.",
      spoken: "En deze video? Die maak je zelf met HomeCheff Studio.",
      onScreen: "Ook zo'n video maken? HomeCheff Studio",
    });
    assert.equal(mismatch.verdict, "FAIL");
  });

  it("keeps one music playhead when dialogue or a commercial changes", () => {
    const music = createContinuousMusicBed({ source: "reggae", durationSeconds: 38.4, sourceOffsetSeconds: 0.824 });
    const timeline = {
      durationSeconds: 38.4,
      sampleRate: STUDIO_MIX_SAMPLE_RATE,
      music,
      clips: [{ id: "studio", layer: "commercial" as const, start: 34.3, duration: 4.1 }],
    };
    const next = replaceTimelineLayer({
      timeline,
      layer: "commercial",
      clips: [{ id: "marketplace", layer: "commercial", start: 29.1, duration: 5.44 }],
    });
    assert.equal(next.music.source, "reggae");
    assert.equal(musicPlayheadAt(next.music, 12), 12.824);
    assert.equal(commercialChangeRestartsMusic(), false);
    assert.equal(dialogueChangeMovesMusicPlayhead(), false);
    const longer = retimeTimelineForDuration({
      timeline: next,
      nextDurationSeconds: 40.2,
      anchors: [{ id: "marketplace", fromEnd: 11.1 }],
    });
    assert.equal(longer.durationSeconds, 40.2);
    assert.equal(longer.music.durationSeconds, 40.2);
    assert.equal(longer.clips.find((clip) => clip.id === "marketplace")?.start, 29.1);
  });

  it("refuses a final pass when the MP4 itself was not measured", () => {
    const finding = finalMp4AudioQc({ measuredExport: false });
    assert.equal(finding.verdict, "NEEDS_REVIEW");
  });

  it("rejects a mixed video bed and overlap even when Emma is recognized", () => {
    const mixed = mixedSourceAsMusicQc({ sourceKind: "MIXED_AUDIO", fromMixedVideo: true });
    assert.equal(mixed.verdict, "FAIL");
    const overlap = commercialOverlapQc({
      overlapCount: 2,
      repeatedDialogueCount: 3,
      commercialRecognized: true,
    });
    assert.equal(overlap.verdict, "FAIL");
  });
});
