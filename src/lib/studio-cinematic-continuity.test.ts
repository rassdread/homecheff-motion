import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  VIDU_CAPABILITY_RECORD,
  comedyContinuityPlan,
  comedySceneState,
  continuityActionForInstruction,
  currentMontageIsConcat,
  missingComedyMotionHc,
  planShotTransition,
  rerenderScope,
  validateContinuityPlan,
} from "@/lib/studio-cinematic-continuity";

describe("comedy continuity", () => {
  it("keeps the current montage as concatenation and plans hard cuts", () => {
    assert.equal(currentMontageIsConcat(), true);
    const dialogue = planShotTransition({
      sameLocation: true,
      sameScreenSides: true,
      directorMotivatedFlip: false,
      nextHasDialogue: true,
      establishing: false,
    });
    assert.equal("kind" in dialogue && dialogue.kind, "j-cut");
    assert.equal("fade" in dialogue && dialogue.fade, false);
    const flipped = planShotTransition({
      sameLocation: true,
      sameScreenSides: false,
      directorMotivatedFlip: false,
      nextHasDialogue: true,
      establishing: false,
    });
    assert.equal("blocked" in flipped, true);
  });

  it("does not describe walking or picking as existing footage", () => {
    const missing = comedyContinuityPlan().filter((shot) => shot.footage === "missing").map((shot) => shot.shotId);
    assert.deepEqual(missing, ["arrival", "vegetable-insert", "picking", "return-walk"]);
    const punch = comedyContinuityPlan().find((shot) => shot.shotId === "punchline");
    assert.equal(punch?.spokenAudio, "GROWN, mon ami. Niet blown!");
    assert.equal(punch?.visibleText, "GROWN, mon ami. Niet blowen!");
    const issues = validateContinuityPlan(comedyContinuityPlan(), comedySceneState());
    assert.equal(issues.some((issue) => issue.code === "missing-action"), true);
    assert.equal(issues.some((issue) => issue.shotId === "picking" && issue.code === "object-dropped"), true);
  });

  it("prices only the missing motion on the existing turbo row", () => {
    const cost = missingComedyMotionHc();
    assert.equal(cost.clips, 4);
    assert.equal(cost.hcEach, 80);
    assert.equal(cost.totalHc, 320);
  });

  it("maps ordinary instructions and limits a rerender", () => {
    assert.equal(continuityActionForInstruction("Laat de camera Rasta volgen wanneer hij naar de tomaten loopt."), "camera-follow");
    assert.equal(continuityActionForInstruction("Behoud de beweging en vervang alleen de stem."), "replace-voice-only");
    assert.deepEqual(rerenderScope("subtitles").preserve, ["motion", "voice", "facial"]);
    assert.deepEqual(rerenderScope("transition").rerun, ["local-compose"]);
  });

  it("records Vidu continuation as unimplemented and untested on the account", () => {
    assert.equal(VIDU_CAPABILITY_RECORD.find((row) => row.name === "video-extension")?.implemented, false);
    assert.equal(VIDU_CAPABILITY_RECORD.find((row) => row.name === "start-end-frame")?.implemented, true);
    assert.equal(VIDU_CAPABILITY_RECORD.every((row) => row.accountGenerationTested === false), true);
  });
});
