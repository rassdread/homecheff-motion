import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildExactFrameContinuationPromptLine,
  assessCastJoin,
  buildCastContinuityJoins,
  buildSegmentJoinPlan,
  chooseContinuityTransition,
  interpolationBlockedByCast,
  planObservedDuplicateCut,
  readCastContinuityFromHandoff,
  resolveFrameContinuityMode,
  resolveMergeDissolveRatio,
  resolveSegmentJoinMode,
  scoreKeyframePairQuick,
  transitionSecondsForJoinMode,
  transitionSecondsForSimilarity,
} from "@/lib/exact-frame-continuity";

describe("exact frame continuity", () => {
  it("detects same image id as continuation", () => {
    const score = scoreKeyframePairQuick({
      endImageId: "img-2",
      startImageId: "img-2",
      endPreviewUrl: "https://a/2.jpg",
      startPreviewUrl: "https://b/2.jpg",
    });
    assert.equal(score.mode, "continuation");
    assert.equal(score.similarity, 1);
    assert.equal(resolveSegmentJoinMode(1), "direct_micro_stitch");
  });

  it("uses lower dissolve when similarity is high", () => {
    assert.equal(resolveMergeDissolveRatio(0.999), 0.02);
    assert.equal(resolveMergeDissolveRatio(0.996), 0.08);
    assert.ok(resolveMergeDissolveRatio(0.98) >= 0.3);
  });

  it("similarity >= 0.998 chooses direct_micro_stitch", () => {
    assert.equal(resolveSegmentJoinMode(0.998), "direct_micro_stitch");
    assert.equal(resolveSegmentJoinMode(0.9985), "direct_micro_stitch");
  });

  it("similarity 0.995–0.998 chooses optical_micro_blend", () => {
    assert.equal(resolveSegmentJoinMode(0.997), "optical_micro_blend");
    assert.equal(resolveSegmentJoinMode(0.995), "optical_micro_blend");
  });

  it("scales transition duration down for exact match", () => {
    const base = 8 / 30;
    const short = transitionSecondsForSimilarity(base, 0.999);
    const long = transitionSecondsForSimilarity(base, 0.98);
    assert.ok(short < long);
    assert.equal(transitionSecondsForJoinMode(base, "direct_micro_stitch"), 1 / 30);
  });

  it("builds continuation prompt line only in continuation mode", () => {
    assert.ok(buildExactFrameContinuationPromptLine("continuation").includes("Continue existing motion"));
    assert.equal(buildExactFrameContinuationPromptLine("normal"), "");
  });

  it("join plan marks continuation above threshold", () => {
    const plan = buildSegmentJoinPlan({
      segmentA: 0,
      segmentB: 1,
      score: { similarity: 0.997, mode: "continuation", reason: "same_url" },
      baseTransitionSec: 0.27,
    });
    assert.equal(plan.mode, "continuation");
    assert.equal(plan.joinMode, "optical_micro_blend");
    assert.equal(resolveFrameContinuityMode(plan.similarity), "continuation");
  });

  it("cuts instead of blending when the same character changes region", () => {
    const rasta = "cmxgs7euv001fkw08764lu15b";
    const before = [
      { characterId: rasta, present: true, region: "right" as const },
      { characterId: "sergio", present: true, region: "center" as const },
      { characterId: "cheff", present: true, region: "left" as const },
    ];
    const after = [
      { characterId: rasta, present: true, region: "left" as const },
      { characterId: "sergio", present: true, region: "center" as const },
      { characterId: "cheff", present: true, region: "right" as const },
    ];
    assert.equal(chooseContinuityTransition({ before, after }), "straight_cut");
    const plan = buildSegmentJoinPlan({
      segmentA: 0,
      segmentB: 1,
      score: { similarity: 0.2, mode: "normal", reason: "different_keyframes" },
      baseTransitionSec: 0.4,
      castContinuity: { before, after },
    });
    assert.equal(plan.mergeType, "straight_cut");
    assert.equal(plan.transitionSec, 1 / 30);
  });

  it("keeps a blend when the cast holds, exits, or is an intentional clone", () => {
    const held = [{ characterId: "rasta", present: true, region: "left" as const }];
    assert.equal(
      chooseContinuityTransition({ before: held, after: held }),
      "continuous_motion"
    );
    assert.equal(
      chooseContinuityTransition({
        before: held,
        after: [{ characterId: "rasta", present: false }],
      }),
      "continuous_motion"
    );
    assert.equal(
      chooseContinuityTransition({
        before: held,
        after: [{ characterId: "rasta", present: true, region: "right" }],
        intentionalCloneIds: ["rasta"],
      }),
      "continuous_motion"
    );
  });

  it("plans a free cut around a proven duplicate window and ignores a clean cast", () => {
    const rasta = "cmxgs7euv001fkw08764lu15b";
    const cut = planObservedDuplicateCut([
      { timeSeconds: 2, cast: [{ characterId: rasta, present: true, region: "right" }] },
      { timeSeconds: 2.6, cast: [], duplicateCharacterIds: [rasta] },
      { timeSeconds: 3, cast: [], duplicateCharacterIds: [rasta] },
      { timeSeconds: 3.8, cast: [{ characterId: rasta, present: true, region: "left" }] },
    ]);
    assert.equal(cut?.cutStartSeconds, 2);
    assert.equal(cut?.cutEndSeconds, 3.8);
    assert.deepEqual(cut?.characterIds, [rasta]);
    assert.equal(planObservedDuplicateCut([
      { timeSeconds: 1, cast: [{ characterId: rasta, present: true, region: "left" }] },
    ]), null);
  });

  it("reads stored cast joins and drops an unknown region", () => {
    const joins = readCastContinuityFromHandoff({
      castContinuityJoins: [
        {
          before: [{ characterId: "rasta", present: true, region: "right" }],
          after: [{ characterId: "rasta", present: true, region: "beside" }],
        },
      ],
    });
    assert.equal(joins[0]?.before[0]?.region, "right");
    assert.equal(joins[0]?.after[0]?.region, undefined);
    assert.equal(readCastContinuityFromHandoff({}).length, 0);
  });

  it("blocks a generative blend when the same character has no measured position", () => {
    const rasta = "cmxgs7euv001fkw08764lu15b";
    const joins = buildCastContinuityJoins([
      [{ characterId: rasta, centerX: 0.86, confidence: 1 }],
      [{ characterId: rasta, centerX: 0.16, confidence: 1, region: "left" }],
    ]);
    assert.equal(joins[0]?.positionConfidence, "unknown");
    assert.equal(joins[0]?.movementDirection, null);
    assert.equal(assessCastJoin(joins[0]!).reason, "unknown_position");
    assert.deepEqual(interpolationBlockedByCast(joins), [0]);
  });

  it("allows a planned walk, camera move, or occlusion and still blocks an unexplained swap", () => {
    const rasta = "cmxgs7euv001fkw08764lu15b";
    const measured = (centerX: number) => ({
      characterId: rasta,
      centerX,
      confidence: 0.9,
      source: "observed_frame" as const,
    });
    const walk = buildCastContinuityJoins([
      { members: [measured(0.2)], directionText: "Rasta walks across the garden" },
      { members: [measured(0.82)] },
    ]);
    assert.equal(assessCastJoin(walk[0]!).reason, "planned_motion");
    assert.equal(assessCastJoin(walk[0]!).blocked, false);
    const camera = buildCastContinuityJoins([
      { members: [measured(0.2)], directionText: "camera pans to a close-up" },
      { members: [measured(0.8)] },
    ]);
    assert.equal(assessCastJoin(camera[0]!).reason, "planned_motion");
    const hidden = buildCastContinuityJoins([
      { members: [measured(0.2)], directionText: "Rasta is hidden behind the basket" },
      { members: [measured(0.8)] },
    ]);
    assert.equal(assessCastJoin(hidden[0]!).reason, "planned_motion");
    const entry = buildCastContinuityJoins([
      [{ characterId: rasta, present: false }],
      [measured(0.5)],
    ]);
    assert.equal(assessCastJoin(entry[0]!).reason, "entry_exit");
    assert.equal(assessCastJoin(entry[0]!).blocked, false);
  });

  it("refuses a generative blend when the reviewed Rasta moves from right to left", () => {
    const rasta = "cmxgs7euv001fkw08764lu15b";
    const cheff = "cmxgs7c7h000xkw08txg58duk";
    const sergio = "cmxgsibbu005vkw08f072si5j";
    const joins = buildCastContinuityJoins([
      [
        { characterId: cheff, centerX: 0.18, confidence: 0.9, source: "observed_frame" },
        { characterId: sergio, centerX: 0.5, confidence: 0.9, source: "observed_frame" },
        { characterId: rasta, centerX: 0.86, confidence: 0.9, source: "observed_frame" },
      ],
      [
        { characterId: rasta, centerX: 0.16, confidence: 0.9, source: "observed_frame" },
        { characterId: sergio, centerX: 0.48, confidence: 0.9, source: "observed_frame" },
        { characterId: cheff, centerX: 0.82, confidence: 0.9, source: "observed_frame" },
      ],
    ]);
    assert.equal(joins[0]?.positionConfidence, "known");
    assert.equal(joins[0]?.expectedCharacterCount, 3);
    assert.match(joins[0]?.movementDirection ?? "", /cmxgs7euv001fkw08764lu15b:right->left/);
    assert.deepEqual(interpolationBlockedByCast(joins), [0]);
    assert.equal(chooseContinuityTransition(joins[0]!), "straight_cut");
    const cut = planObservedDuplicateCut([
      { timeSeconds: 0.8, cast: [{ characterId: rasta, present: true, region: "right" }] },
      { timeSeconds: 1.4, cast: [], duplicateCharacterIds: [rasta] },
      { timeSeconds: 3, cast: [], duplicateCharacterIds: [rasta] },
      { timeSeconds: 3.8, cast: [{ characterId: rasta, present: true, region: "left" }] },
    ]);
    assert.equal(cut?.cutStartSeconds, 0.8);
    assert.equal(cut?.cutEndSeconds, 3.8);
  });
});
