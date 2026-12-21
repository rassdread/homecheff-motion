import assert from "node:assert/strict";
import test from "node:test";
import {
  cardReadTimeQc,
  commercialCardsFromPlan,
  commercialVoiceoversFromPlan,
  countWindowOverlaps,
  planSequentialFinish,
  resyncCuesAfterCut,
  sequenceCommercialTakes,
} from "./studio-live-commercial-sequence";
import {
  abruptVolumeJumpQc,
  brandContinuityAcrossScenesQc,
  brandScaleQc,
  distortedLogoQc,
  finishQcAllowsAutoPass,
  overlappingWindowQc,
  shortFaceMotionQc,
} from "./studio-live-finish-qc";
import { LOCAL_FIRST_REPAIR_ORDER, planLocalFirstRepair, planTargetedRepair } from "./studio-live-repair";

test("v25 commercial timing overlaps cards and voice-overs", () => {
  const cards = [
    { id: "market", start: 29.58, end: 31.86 },
    { id: "studio", start: 30.79, end: 32.79 },
  ];
  const voices = [
    { id: "emma", start: 22.58, end: 31.86 },
    { id: "studio", start: 30.79, end: 34.79 },
  ];
  assert.equal(countWindowOverlaps(cards), 1);
  assert.equal(countWindowOverlaps(voices), 1);
  assert.equal(overlappingWindowQc("text", 1).verdict, "fail");
  assert.equal(overlappingWindowQc("voice", 1).verdict, "fail");
});

test("sequential finish keeps cards and voice-overs apart", () => {
  const delayed = sequenceCommercialTakes([
    { id: "emma", start: 22.58, seconds: 9.28 },
    { id: "studio", start: 30.79, seconds: 4 },
  ]);
  assert.equal(delayed[1]!.start >= delayed[0]!.start + delayed[0]!.seconds + 0.15, true);
  const plan = planSequentialFinish({
    pictureSeconds: 35.83,
    emmaStart: 22.58,
    emmaSeconds: 9.28,
    studioSeconds: 4,
  });
  assert.equal(countWindowOverlaps(commercialCardsFromPlan(plan)), 0);
  assert.equal(countWindowOverlaps(commercialVoiceoversFromPlan(plan)), 0);
  assert.equal(plan.marketStart >= plan.emmaEnd + 0.15, true);
  assert.equal(plan.studioStart >= plan.marketEnd + 0.15, true);
  assert.equal(plan.studioVoStart >= plan.marketEnd + 0.15, true);
  assert.equal(plan.studioVoStart, plan.studioStart);
  assert.equal(plan.endStart >= plan.studioEnd + 0.15, true);
  assert.equal(plan.pictureSeconds > 35.83, true);
  assert.equal(cardReadTimeQc(commercialCardsFromPlan(plan).filter((card) => card.id !== "emma")).every((finding) => finding.verdict === "pass"), true);
});

test("short commercial cards fail minimum read time", () => {
  const findings = cardReadTimeQc([{ id: "market", start: 32, end: 32.8 }]);
  assert.equal(findings[0]?.verdict, "fail");
});

test("montage cuts resync later cues and drop swallowed cues", () => {
  const cues = resyncCuesAfterCut([
    { start: 1, end: 2 },
    { start: 4.2, end: 4.35 },
    { start: 5.1, end: 6.2 },
  ], 4.18, 0.2);
  assert.deepEqual(cues[0], { start: 1, end: 2 });
  assert.equal(cues.some((cue) => cue.start === 4.2), false);
  assert.equal(cues[1]?.start, 4.9);
});

test("small Praxis logo and leftover fragments fail brand finish QC", () => {
  assert.equal(brandScaleQc({
    observedLetterHeight: 36,
    referenceLetterHeight: 78,
    observedFacadeHeight: 430,
    referenceFacadeHeight: 430,
  }).verdict, "fail");
  assert.equal(distortedLogoQc({ garbled: true, leftoverFragments: false, visibleMask: false }).verdict, "fail");
  assert.equal(brandContinuityAcrossScenesQc([36, 82]).verdict, "fail");
  assert.equal(finishQcAllowsAutoPass([
    brandScaleQc({ observedLetterHeight: 78, referenceLetterHeight: 78, observedFacadeHeight: 430, referenceFacadeHeight: 430 }),
  ]), false);
});

test("short unnatural face motion fails and stays reviewable", () => {
  assert.equal(shortFaceMotionQc({ durationSeconds: 0.22, unnaturalExpression: true, mouthJitter: true }).verdict, "fail");
  assert.equal(shortFaceMotionQc({ durationSeconds: 0.22 }).verdict, "needs_human");
  assert.equal(shortFaceMotionQc({ durationSeconds: null }).verdict, "not_run");
});

test("abrupt volume jumps fail and quiet mixes stay a listen test", () => {
  assert.equal(abruptVolumeJumpQc([{ time: 1, db: -18 }, { time: 1.1, db: -4 }]).verdict, "fail");
  assert.equal(abruptVolumeJumpQc([{ time: 1, db: -18 }, { time: 1.1, db: -19 }]).verdict, "needs_human");
});

test("final export QC fails overlapping commercials and short read time", async () => {
  const { finalExportQc, customerDeliveryAllowed } = await import("./studio-live-qc");
  const overlap = finalExportQc({
    hasDialogue: true,
    hasMusic: true,
    hasSubtitles: true,
    hasBranding: true,
    hasEndCard: true,
    hasFinalPose: true,
    musicOverDialogue: false,
    textOverlapCount: 1,
    voiceOverlapCount: 1,
    commercialCards: [{ id: "market", start: 32, end: 32.7 }],
  });
  assert.equal(overlap.some((finding) => finding.id === "text-overlap" && finding.verdict === "fail"), true);
  assert.equal(overlap.some((finding) => finding.id === "voice-overlap" && finding.verdict === "fail"), true);
  assert.equal(overlap.some((finding) => finding.id === "market-read-time" && finding.verdict === "fail"), true);
  assert.equal(customerDeliveryAllowed(overlap), false);
});

test("small defects follow local-first repair and never spend a closed budget", () => {
  assert.deepEqual([...LOCAL_FIRST_REPAIR_ORDER], [
    "local_montage",
    "remove_disturbing_frames",
    "reuse_reaction",
    "local_image_correction",
    "paid_regeneration",
  ]);
  assert.equal(planLocalFirstRepair({ defect: "overlappende tekstkaarten" }).step, "local_montage");
  assert.equal(planLocalFirstRepair({ defect: "grimas rond seconde 4" }).step, "remove_disturbing_frames");
  assert.equal(planLocalFirstRepair({ defect: "Praxis logo te klein" }).step, "local_image_correction");
  assert.equal(planLocalFirstRepair({ defect: "grimas", localAttempts: 4, paidBudgetUsd: 0 }).pictureRegen, false);
  assert.equal(planLocalFirstRepair({ defect: "onzeker", uncertain: true }).needsHuman, true);
  assert.equal(planTargetedRepair("ontbrekende ondertiteling").pictureRegen, false);
});
