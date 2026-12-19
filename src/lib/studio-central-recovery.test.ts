import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCastContinuityJoins } from "@/lib/exact-frame-continuity";
import {
  assessCrowdFrame,
  observationsFromPersonDetections,
} from "@/lib/studio-character-position-from-detection";
import { decideLipsyncServiceRequest } from "@/lib/studio-orchestrator-execution";
import { quoteCentralProduction, quoteMotionClip } from "@/lib/studio-video-hc-pricing";

const RASTA = "cmxgs7euv001fkw08764lu15b";
const CHEFF = "cmxgs7c7h000xkw08txg58duk";
const SERGIO = "cmxgsibbu005vkw08f072si5j";

function person(cx: number, confidence: number) {
  return {
    label: "person",
    confidence,
    box: { x: cx - 0.08, y: 0.2, width: 0.16, height: 0.5 },
  };
}

describe("central recovery", () => {
  it("does not assign character ids when the Marketplace frame contains three people", () => {
    const measured = observationsFromPersonDetections({
      characterIds: [CHEFF, SERGIO, RASTA],
      detections: [person(0.847, 0.96), person(0.507, 0.954), person(0.196, 0.951)],
    });
    assert.equal(measured.unassignedPersonCount, 3);
    const joins = buildCastContinuityJoins([measured.members, measured.members]);
    assert.equal(joins[0]?.positionConfidence, "unknown");
    assert.equal(joins[0]?.unmeasuredCharacterIds?.includes(RASTA), true);
  });

  it("assigns the only person box when the scene lists one character", () => {
    const measured = observationsFromPersonDetections({
      characterIds: [CHEFF],
      detections: [person(0.62, 0.91), { label: "tie", confidence: 0.8, box: { x: 0.4, y: 0.4, width: 0.05, height: 0.1 } }],
    });
    assert.equal(measured.unassignedPersonCount, 0);
    assert.equal(measured.members[0]?.characterId, CHEFF);
    assert.equal(measured.members[0]?.source, "vision_box");
    assert.ok(Math.abs((measured.members[0]?.centerX ?? 0) - 0.62) < 0.001);
  });

  it("ignores a person box below the continuity confidence threshold", () => {
    const measured = observationsFromPersonDetections({
      characterIds: [RASTA],
      detections: [person(0.74, 0.495)],
    });
    assert.equal(measured.unassignedPersonCount, 0);
    assert.equal(measured.members[0]?.source, undefined);
  });

  it("builds a lipsync provider request only for one visible speaker with media", () => {
    const narration = decideLipsyncServiceRequest({
      speechRole: "external_narration",
      lipsyncCoverage: "none",
      targetCharacterId: null,
    });
    assert.equal(narration.send, false);
    assert.equal(narration.reason, "external_narration");

    const crowd = decideLipsyncServiceRequest({
      speechRole: "on_screen_dialogue",
      lipsyncCoverage: "shot_reverse",
      targetCharacterId: CHEFF,
      speakerStillUrl: "https://example.com/group.jpg",
      audioUrl: "https://example.com/line.mp3",
    });
    assert.equal(crowd.send, false);
    assert.equal(crowd.reason, "shot_reverse_required");
    assert.equal(crowd.targetCharacterId, CHEFF);

    const ready = decideLipsyncServiceRequest({
      speechRole: "on_screen_dialogue",
      lipsyncCoverage: "single_face",
      targetCharacterId: CHEFF,
      speakerStillUrl: "https://example.com/cheff.jpg",
      audioUrl: "https://example.com/line.mp3",
    });
    assert.equal(ready.send, true);
    assert.equal(ready.providerInput, "single_still_and_audio");
  });

  it("prices 5-second motion units and blocks an unpriced image edit", () => {
    const clip = quoteMotionClip(10);
    assert.equal(clip.ok, true);
    if (clip.ok) {
      assert.equal(clip.hc, 160);
      assert.equal(clip.providerUsd, 0.55);
    }
    assert.equal(quoteMotionClip(8).ok, false);

    const blocked = quoteCentralProduction({
      motionClipSeconds: [5],
      catalogActions: [{ action: "voice_generation", quantity: 6 }],
      unpricedActions: ["image_edit"],
      localActions: ["montage", "subtitle_processing"],
    });
    assert.equal(blocked.totalHc, null);
    assert.deepEqual(blocked.blockedActions, ["image_edit"]);
    const voice = blocked.lines.find((line) => line.action === "voice_generation");
    assert.equal(voice?.hc, 48);
    assert.equal(voice?.providerUsd, 0.18);
    const montage = blocked.lines.find((line) => line.action === "montage");
    assert.equal(montage?.hc, 0);

    const open = quoteCentralProduction({
      motionClipSeconds: [5, 5, 5, 5, 5, 5],
      localActions: ["montage"],
    });
    assert.equal(open.totalHc, 480);
    assert.equal(open.totalProviderUsd, 1.65);
  });

  it("keeps a sub-threshold fourth person as a suspicion, not an identity", () => {
    const frame = assessCrowdFrame({
      expectedCharacterCount: 3,
      detections: [person(0.844, 0.97), person(0.268, 0.95), person(0.549, 0.94), person(0.743, 0.495)],
    });
    assert.equal(frame.confirmedPersonCount, 3);
    assert.equal(frame.suspectedPersonCount, 1);
    assert.equal(frame.status, "suspected_unidentified_person");
    const assigned = observationsFromPersonDetections({
      characterIds: [CHEFF, SERGIO, RASTA],
      detections: [person(0.844, 0.97), person(0.268, 0.95), person(0.549, 0.94), person(0.743, 0.495)],
    });
    assert.equal(assigned.members.every((member) => member.source == null), true);
  });
});
