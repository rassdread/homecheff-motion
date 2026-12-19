import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  contaminatedTrackDetected,
  postRenderDuplicateCheck,
  preRenderDuplicateCheck,
} from "./studio-2-audio-duplicate-qc";
import { isolateCustomerAssets, type AudioAssetRecord, type MixPlan } from "./studio-2-audio-registry";

function asset(partial: Partial<AudioAssetRecord> & Pick<AudioAssetRecord, "audioId" | "kind">): AudioAssetRecord {
  return {
    projectId: "bakery-1",
    customerId: "baker",
    sourceFiles: [partial.audioId],
    sourceVersions: ["v1"],
    spokenLineIds: [],
    containsMusic: partial.kind === "MUSIC",
    containsEffects: partial.kind === "SOUND_EFFECTS",
    duration: 12,
    sampleRate: 48000,
    timelineVersion: "t1",
    checksum: partial.audioId,
    generationMethod: "local-mix",
    rightsStatus: "unverified",
    ...partial,
  };
}

function plan(partial: Partial<MixPlan> = {}): MixPlan {
  return {
    dialogue: [],
    music: [asset({ audioId: "music", kind: "MUSIC" })],
    ambience: [asset({ audioId: "room", kind: "AMBIENCE" })],
    effects: [asset({ audioId: "oven", kind: "SOUND_EFFECTS" })],
    masters: [],
    ...partial,
  };
}

describe("generic duplicate audio qc", () => {
  it("passes one speaker with background music", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "hello", kind: "DIALOGUE", spokenLineIds: ["hello"] })],
      }),
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" }],
    });
    assert.equal(result.verdict, "PASS");
  });

  it("passes two people in conversation", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [
          asset({ audioId: "ask", kind: "DIALOGUE", spokenLineIds: ["ask"] }),
          asset({ audioId: "answer", kind: "DIALOGUE", spokenLineIds: ["answer"] }),
        ],
      }),
      plannedLines: [
        { id: "ask", speakerId: "guest", start: 1, end: 2, variantId: "v1" },
        { id: "answer", speakerId: "baker", start: 2.3, end: 4, variantId: "v1" },
      ],
    });
    assert.equal(result.verdict, "PASS");
  });

  it("passes four separate speakers", () => {
    const ids = ["a", "b", "c", "d"];
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: ids.map((id) => asset({ audioId: id, kind: "DIALOGUE", spokenLineIds: [id] })),
      }),
      plannedLines: ids.map((id, index) => ({ id, speakerId: id, start: index * 2, end: index * 2 + 1.5, variantId: "v1" })),
    });
    assert.equal(result.verdict, "PASS");
  });

  it("blocks an old master beside new dialogue", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "new-hello", kind: "DIALOGUE", spokenLineIds: ["hello"] })],
        masters: [asset({ audioId: "old-master", kind: "MASTER_AUDIO", spokenLineIds: ["hello"] })],
      }),
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v2" }],
    });
    assert.equal(result.verdict, "FAIL");
    assert.ok(result.reasons.includes("master-alongside-dialogue"));
  });

  it("blocks the episode 2 effects.mp3 failure when hidden speech sits in the effects stem", () => {
    const dirty = asset({
      audioId: "effects.mp3",
      kind: "SOUND_EFFECTS",
      spokenLineIds: ["verborgen-dialoog"],
      containsMusic: false,
      sourceFiles: ["effects.mp3"],
    });
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "nieuwe-dialoog", kind: "DIALOGUE", spokenLineIds: ["regel-1"] })],
        effects: [dirty],
      }),
      plannedLines: [{ id: "regel-1", speakerId: "rasta", start: 1, end: 3, variantId: "v74" }],
    });
    assert.equal(result.verdict, "FAIL");
    assert.equal(result.reasons.some((reason) => reason.includes("contaminated-effects")), true);
  });

  it("blocks an effects stem with hidden dialogue", () => {
    const dirty = asset({ audioId: "effects", kind: "SOUND_EFFECTS", spokenLineIds: ["hello"], containsMusic: false });
    assert.equal(contaminatedTrackDetected(dirty), true);
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "hello", kind: "DIALOGUE", spokenLineIds: ["hello"] })],
        effects: [dirty],
      }),
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" }],
    });
    assert.equal(result.verdict, "FAIL");
  });

  it("blocks duplicate music beds", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        music: [
          asset({ audioId: "music-a", kind: "MUSIC", checksum: "same" }),
          asset({ audioId: "music-b", kind: "MUSIC", checksum: "same" }),
        ],
      }),
      plannedLines: [],
    });
    assert.equal(result.verdict, "FAIL");
    assert.ok(result.reasons.includes("duplicate-music"));
  });

  it("blocks doubled water effects", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        effects: [
          asset({ audioId: "water-a", kind: "SOUND_EFFECTS", sourceFiles: ["sfx-water.mp3"] }),
          asset({ audioId: "water-b", kind: "SOUND_EFFECTS", sourceFiles: ["lamp-water.mp3"] }),
        ],
      }),
      plannedLines: [],
    });
    assert.equal(result.verdict, "FAIL");
    assert.ok(result.reasons.includes("duplicate-water"));
  });

  it("fails a delayed copy of the same voice after render", () => {
    const result = postRenderDuplicateCheck({
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" }],
      detectedLineIds: ["hello"],
      silenceWindows: [],
      speechInSilence: false,
      delayedCopyDetected: true,
      extraSpeechDetected: true,
      measurementReliable: true,
    });
    assert.equal(result.verdict, "FAIL");
  });

  it("fails old and new versions of the same sentence", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "twenty-new", kind: "DIALOGUE", spokenLineIds: ["twenty"], sourceVersions: ["v2"] })],
        effects: [asset({ audioId: "fx", kind: "SOUND_EFFECTS", spokenLineIds: ["twenty"] })],
      }),
      plannedLines: [{ id: "twenty", speakerId: "host", start: 4, end: 6, variantId: "v2" }],
    });
    assert.equal(result.verdict, "FAIL");
  });

  it("passes a product video with one voice-over", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "vo", kind: "DIALOGUE", spokenLineIds: ["vo"] })],
      }),
      plannedLines: [{ id: "vo", speakerId: "maker", start: 0.4, end: 6, variantId: "v1" }],
    });
    assert.equal(result.verdict, "PASS");
  });

  it("allows a directed group reaction", () => {
    const result = postRenderDuplicateCheck({
      plannedLines: [
        { id: "group", speakerId: "all", start: 8, end: 9, variantId: "v1" },
      ],
      detectedLineIds: ["group", "group"],
      silenceWindows: [],
      speechInSilence: false,
      delayedCopyDetected: false,
      extraSpeechDetected: false,
      directedOverlaps: [{ lineIds: ["group"], reason: "group-reaction" }],
      measurementReliable: true,
    });
    assert.equal(result.verdict, "PASS");
  });

  it("keeps comic silences free of speech", () => {
    const clean = postRenderDuplicateCheck({
      plannedLines: [{ id: "no", speakerId: "owner", start: 10, end: 12, variantId: "v1" }],
      detectedLineIds: ["no"],
      silenceWindows: [{ start: 8, end: 10 }],
      speechInSilence: false,
      delayedCopyDetected: false,
      extraSpeechDetected: false,
      measurementReliable: true,
    });
    const dirty = postRenderDuplicateCheck({
      plannedLines: [{ id: "no", speakerId: "owner", start: 10, end: 12, variantId: "v1" }],
      detectedLineIds: ["no"],
      silenceWindows: [{ start: 8, end: 10 }],
      speechInSilence: true,
      delayedCopyDetected: false,
      extraSpeechDetected: true,
      measurementReliable: true,
    });
    assert.equal(clean.verdict, "PASS");
    assert.equal(dirty.verdict, "FAIL");
  });

  it("lets a customer change only music", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "hello", kind: "DIALOGUE", spokenLineIds: ["hello"] })],
        music: [asset({ audioId: "music-b", kind: "MUSIC", sourceVersions: ["v2"] })],
      }),
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" }],
    });
    assert.equal(result.verdict, "PASS");
  });

  it("lets a customer change only one spoken line", () => {
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [
          asset({ audioId: "hello", kind: "DIALOGUE", spokenLineIds: ["hello"] }),
          asset({ audioId: "ask-v2", kind: "DIALOGUE", spokenLineIds: ["ask"], sourceVersions: ["v2"] }),
        ],
      }),
      plannedLines: [
        { id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" },
        { id: "ask", speakerId: "guest", start: 3.2, end: 4.4, variantId: "v2" },
      ],
    });
    assert.equal(result.verdict, "PASS");
  });

  it("restores a previous version without mixing customers", () => {
    const bakery = asset({ audioId: "bakery-master", kind: "MASTER_AUDIO", customerId: "baker", projectId: "bakery-1" });
    const salon = asset({ audioId: "salon-master", kind: "MASTER_AUDIO", customerId: "salon", projectId: "salon-1" });
    const isolated = isolateCustomerAssets([bakery, salon], "baker", "bakery-1");
    assert.deepEqual(isolated.map((row) => row.audioId), ["bakery-master"]);
    const result = preRenderDuplicateCheck({
      plan: plan({
        dialogue: [asset({ audioId: "hello", kind: "DIALOGUE", spokenLineIds: ["hello"] })],
        masters: [],
      }),
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" }],
    });
    assert.equal(result.verdict, "PASS");
  });

  it("returns UNCERTAIN when the measurement is unreliable", () => {
    const result = postRenderDuplicateCheck({
      plannedLines: [{ id: "hello", speakerId: "baker", start: 1, end: 3, variantId: "v1" }],
      detectedLineIds: ["hello"],
      silenceWindows: [],
      speechInSilence: false,
      delayedCopyDetected: false,
      extraSpeechDetected: false,
      measurementReliable: false,
    });
    assert.equal(result.verdict, "UNCERTAIN");
  });

  it("does not hardcode one episode in the generic audio checks", () => {
    const source = readFileSync(new URL("./studio-2-audio-duplicate-qc.ts", import.meta.url), "utf8")
      + readFileSync(new URL("./studio-2-audio-registry.ts", import.meta.url), "utf8");
    for (const banned of ["Rasta", "Wioleta", "Sergio", "onder-de-lampen", "wioletasiwo"]) {
      assert.equal(source.includes(banned), false);
    }
  });
});
