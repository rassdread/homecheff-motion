import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assessProductionOutputContract,
  snapSceneDurationToInstantTransition,
} from "@/lib/studio-production-output-contract";

describe("production output contract", () => {
  it("snaps a 6 second scene to the 5 second motion step", () => {
    assert.equal(snapSceneDurationToInstantTransition(6), 5);
    assert.equal(snapSceneDurationToInstantTransition(5), 5);
    assert.equal(snapSceneDurationToInstantTransition(8), 8);
  });

  it("rejects the Journey plan as 9:16 and as 24 seconds", () => {
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [6, 6, 6, 6],
      requestedAspect: "9:16",
    });
    assert.equal(contract.plannedTotalSeconds, 24);
    assert.equal(contract.requestedSegmentSeconds, 5);
    assert.equal(contract.requestedTotalSeconds, 15);
    assert.equal(contract.maximumTotalSeconds, 21);
    assert.equal(contract.providerStillSize, "1024x1536");
    assert.equal(contract.providerStillAspect, "2:3");
    assert.equal(contract.viduMultiframeSendsAspect, false);
    assert.equal(contract.aspectAchievable, false);
    assert.equal(contract.durationAchievable, false);
    assert.equal(contract.achievable, false);
    assert.ok(contract.blockers.includes("ASPECT_FOLLOWS_STILL"));
    assert.ok(contract.blockers.includes("DURATION_EXCEEDS_VIDU_MULTIFRAME"));
    assert.ok(contract.blockers.includes("SCENE_DURATION_SNAPPED"));
  });

  it("accepts four 5 second scenes when the request is already 16:9", () => {
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [5, 5, 5, 5],
      requestedAspect: "16:9",
    });
    assert.equal(contract.achievable, true);
    assert.deepEqual(contract.blockers, []);
  });
});
