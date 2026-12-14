import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assessCastJoin,
  assessObjectContinuity,
  buildCastContinuityJoins,
  expectedInstances,
  movementIntentFromDirection,
} from "@/lib/exact-frame-continuity";
import { interpretCustomerProductionRequest } from "@/lib/studio-motion-route";
import { selectCinematicTransition } from "@/lib/studio-orchestrator-execution";
import { selectMotionEngine } from "@/lib/studio-motion-route";

const observed = (characterId: string, centerX: number) => ({
  characterId,
  centerX,
  source: "observed_frame" as const,
  confidence: 1,
});

describe("motion route", () => {
  it("does not turn a walk into a camera push-in when only one frame exists", () => {
    const route = selectMotionEngine({
      requestText: "Laat hetzelfde personage van de stoel opstaan en naar de deur lopen",
      startImageUrl: "https://cdn.example/a.png",
      endImageUrl: "https://cdn.example/a.png",
    });
    assert.equal(route.kind, "character");
    assert.equal(route.engine, "blocked_missing_assets");
    assert.equal(route.execute, false);
    assert.ok(route.estimatedHc > 80);
    assert.equal(movementIntentFromDirection("the camera follows while he walks"), "walk");
  });

  it("uses start-end for two approved poses and multiframe for a longer sequence", () => {
    const pair = selectMotionEngine({
      requestText: "stand up and walk",
      startImageUrl: "https://cdn.example/a.png",
      endImageUrl: "https://cdn.example/b.png",
    });
    assert.equal(pair.engine, "start_end");
    assert.equal(pair.execute, false);
    const story = selectMotionEngine({
      requestText: "continuous story",
      frameCount: 4,
    });
    assert.equal(story.engine, "multiframe");
    const camera = selectMotionEngine({ requestText: "gentle push in on the garden" });
    assert.equal(camera.kind, "camera");
    assert.notEqual(camera.kind, "character");
  });

  it("keeps one instance when someone stands up, and two when a clone is requested", () => {
    const stands = buildCastContinuityJoins([
      { members: [observed("rasta", 0.4)], directionText: "sitting, then stands up" },
      { members: [observed("rasta", 0.42)], directionText: "stands up beside the chair" },
    ]);
    assert.equal(assessCastJoin(stands[0]!).blocked, false);
    assert.equal(expectedInstances({ characterId: "rasta", present: true }).count, 1);
    assert.equal(
      expectedInstances({ characterId: "rasta", present: true, intentionalClone: true }).count,
      2
    );
    assert.equal(
      expectedInstances({ characterId: "rasta", present: false, visibility: "occluded" }).sameInstance,
      true
    );
  });

  it("blocks a silent object swap and a basket that fills itself", () => {
    const swapped = assessObjectContinuity({
      before: [{ objectId: "buds", holderId: "rasta", visibility: "visible" }],
      after: [{ objectId: "tomatoes", holderId: "rasta", visibility: "visible" }],
      actionText: "they keep talking",
    });
    assert.equal(swapped.code, "silent_transform");
    const early = assessObjectContinuity({
      before: [{ objectId: "basket", holderId: "rasta", visibility: "visible", condition: "empty" }],
      after: [{ objectId: "basket", holderId: "rasta", visibility: "visible", condition: "full" }],
      actionText: "stands still",
    });
    assert.equal(early.code, "filled_early");
    const picked = assessObjectContinuity({
      before: [{ objectId: "basket", holderId: "rasta", visibility: "visible", condition: "empty" }],
      after: [{ objectId: "basket", holderId: "rasta", visibility: "visible", condition: "full" }],
      actionText: "picks the tomatoes into the basket",
    });
    assert.equal(picked.ok, true);
  });

  it("plans a free j-cut and a paid walk without executing the walk", () => {
    const edit = interpretCustomerProductionRequest(
      "Maak een nieuwe korte montage van de bestaande tuinbeelden. Laat de stem al beginnen terwijl beide personages nog in beeld zijn. Geen nieuwe AI-generaties."
    );
    assert.equal(edit?.kind, "existing-j-cut");
    assert.equal(edit && "execute" in edit && edit.execute, true);
    assert.equal(edit?.estimatedHc, 0);
    const earlier = interpretCustomerProductionRequest("Laat de stem iets eerder beginnen");
    assert.equal(earlier?.kind, "earlier-speech");
    assert.equal(earlier?.leadSeconds, 0.5);
    const timed = interpretCustomerProductionRequest(
      "Maak een nieuwe korte montage van de bestaande tuinbeelden en de bestaande punchline van CHEFF. Laat CHEFF ongeveer 0,35 seconden voordat zijn close-up verschijnt al beginnen met spreken. Behoud de oorspronkelijke beweging en het geluid. Gebruik alleen bestaande bestanden. Maak geen nieuwe AI-generaties."
    );
    assert.equal(timed?.execute, true);
    assert.equal(timed?.estimatedHc, 0);
    assert.equal(timed?.leadSeconds, 0.35);
    const sooner = interpretCustomerProductionRequest(
      "Laat CHEFF nog iets eerder beginnen met spreken en verander verder niets."
    );
    assert.equal(sooner?.kind, "earlier-speech");
    assert.equal(sooner?.leadSeconds, 0.6);
    assert.equal(sooner?.estimatedHc, 0);
    const paid = interpretCustomerProductionRequest("Laat hem naar de tuin lopen en groente plukken");
    assert.equal(paid?.kind, "paid-character-motion");
    assert.equal(paid?.execute, false);
    assert.equal(paid?.estimatedHc, 196);
    if (paid?.kind === "paid-character-motion") {
      assert.deepEqual(paid.missing, [
        "approved-start-frame",
        "approved-intermediate-frame",
        "approved-end-frame",
      ]);
    }
    const join = buildCastContinuityJoins([
      { members: [observed("a", 0.2), observed("b", 0.8)], directionText: "both stay" },
      { members: [observed("a", 0.5), observed("b", 0.8)], directionText: "only the first walks" },
    ]);
    const selected = selectCinematicTransition({ join: join[0] ?? null, directionText: "only the first walks" });
    assert.equal(selected.generativeAllowed, true);
    assert.equal(selected.reason, "planned_motion");
  });
});
