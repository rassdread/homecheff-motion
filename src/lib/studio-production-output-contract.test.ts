import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCastContinuityJoins } from "@/lib/exact-frame-continuity";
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

  it("plans 30 seconds as three start-end clips and keeps the 9:16 crop unpaid", () => {
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [6, 6, 6, 6],
      requestedAspect: "9:16",
      requestedDurationSeconds: 30,
    });
    assert.equal(contract.plannedTotalSeconds, 24);
    assert.equal(contract.playableSeconds, 18);
    assert.equal(contract.endpointSeconds, 6);
    assert.equal(contract.maximumTotalSeconds, 21);
    assert.equal(contract.compositeMaxSeconds, 48);
    assert.equal(contract.motion.operation, "start_end");
    assert.deepEqual(contract.motion.segmentSeconds, [10, 10, 10]);
    assert.equal(contract.durationAchievable, true);
    assert.equal(contract.providerStillAspect, "2:3");
    assert.equal(contract.verticalCrop?.cropWidth, 864);
    assert.equal(contract.verticalCrop?.sideLossPx, 80);
    assert.equal(contract.paidRenderAllowed, false);
    assert.ok(contract.blockers.includes("ASPECT_REQUIRES_SAFE_CROP"));
  });

  it("blocks a request longer than the stitched provider maximum", () => {
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [6, 6, 6, 6],
      requestedAspect: "16:9",
      requestedDurationSeconds: 50,
    });
    assert.equal(contract.durationAchievable, false);
    assert.equal(contract.compositeMaxSeconds, 48);
    assert.ok(contract.blockers.includes("DURATION_EXCEEDS_COMPOSITE"));
  });

  it("accepts four 5 second scenes when the request is already 16:9", () => {
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [5, 5, 5, 5],
      requestedAspect: "16:9",
    });
    assert.equal(contract.achievable, true);
    assert.deepEqual(contract.blockers, []);
    assert.deepEqual(contract.continuityBlockedJoinIndexes, []);
  });

  it("blocks a paid motion request when the observed cast cannot be interpolated", () => {
    const joins = buildCastContinuityJoins([
      [{ characterId: "rasta", centerX: 0.86, confidence: 0.9, source: "observed_frame" }],
      [{ characterId: "rasta", centerX: 0.16, confidence: 0.9, source: "observed_frame" }],
    ]);
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [5, 5],
      requestedAspect: "16:9",
      castContinuity: joins,
    });
    assert.equal(contract.paidRenderAllowed, false);
    assert.deepEqual(contract.continuityBlockedJoinIndexes, [0]);
    assert.ok(contract.blockers.includes("CONTINUITY_REQUIRES_CUT"));
  });

  it("does not treat an unknown shared character position as a safe interpolation", () => {
    const joins = buildCastContinuityJoins([
      [{ characterId: "cmxgs7euv001fkw08764lu15b" }],
      [{ characterId: "cmxgs7euv001fkw08764lu15b" }],
    ]);
    const contract = assessProductionOutputContract({
      sceneDurationsSeconds: [5, 5],
      requestedAspect: "16:9",
      castContinuity: joins,
    });
    assert.equal(contract.paidRenderAllowed, false);
    assert.ok(contract.blockers.includes("CONTINUITY_POSITION_UNKNOWN"));
  });
});
