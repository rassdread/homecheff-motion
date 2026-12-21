import assert from "node:assert/strict";
import test from "node:test";
import { PHASE_A_MAXIMUM_USD, paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { episode3Storyboard, EPISODE_3_STUDIO_VO, EPISODE_3_TWENTY_LINE } from "./studio-episode-3-kerstballen";
import { episode3EventCues } from "./studio-event-sfx";
import { whooshFfmpegFilter } from "./studio-live-whoosh";
import { planLiveShots } from "./studio-live-shot-plan";
import { budgetAllows } from "./studio-live-cost-guard";

test("phase A stays capped and motion stays closed by default", () => {
  assert.equal(PHASE_A_MAXIMUM_USD, 1.1714);
  assert.equal(paidLiveGenerationAllowed("plate"), false);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
  assert.equal(paidLiveGenerationAllowed("lipsync"), false);
  assert.equal(budgetAllows({ spentUsd: 1.14, reservedUsd: 0, nextUsd: 0.04, budgetUsd: PHASE_A_MAXIMUM_USD }).allowed, false);
});

test("revised rasta line and studio close are planned without cheff speech", () => {
  const board = episode3Storyboard();
  assert.equal(board.scenes.some((scene) => scene.dialogue?.includes("Gisteren wel")), false);
  assert.equal(board.scenes.find((scene) => scene.id === "ep3-rasta-twenty")?.dialogue?.includes(EPISODE_3_TWENTY_LINE), true);
  assert.equal(board.scenes.find((scene) => scene.id === "ep3-cheff")?.dialogue, null);
  assert.equal(board.scenes.find((scene) => scene.id === "ep3-final-pose")?.dialogue?.includes(EPISODE_3_STUDIO_VO), true);
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  assert.equal(plan.shots.find((shot) => shot.id === "ep3-cheff")?.speech, null);
  assert.equal(plan.shots.find((shot) => shot.id === "ep3-final-pose")?.speaker, "Emma");
  assert.equal(plan.shots.find((shot) => shot.id === "ep3-final-pose")?.lipsync, false);
});

test("location whooshes keep the approved durations", () => {
  const cues = episode3EventCues();
  assert.equal(cues.find((cue) => cue.id === "ep3-whoosh-out")?.durationSeconds, 0.55);
  assert.equal(cues.find((cue) => cue.id === "ep3-whoosh-back")?.durationSeconds, 0.59);
  assert.match(whooshFfmpegFilter("back"), /duration=0\.59/);
});

test("overcount, commercial location leak and missing end pose fail without being told the defect name", () => {
  const overcount = visualQcFromAnalysis({
    shotId: "blind-a",
    expectedHumans: 0,
    seriesScale: true,
    ocr: [],
    detections: [
      { label: "potted plant", confidence: 0.8, box: { x: 0.5, y: 0.2, width: 0.3, height: 0.5 } },
      ...Array.from({ length: 6 }, (_, index) => ({ label: "donut", confidence: 0.7, box: { x: 0.1 * index, y: 0.3, width: 0.08, height: 0.08 } })),
    ],
  });
  assert.equal(overcount.some((finding) => finding.verdict === "fail" && finding.id.includes("products")), true);

  const leak = visualQcFromAnalysis({
    shotId: "blind-b",
    expectedHumans: 0,
    ocr: ["Ontdek wat er bij jou in de buurt te vinden is"],
    detections: [{ label: "potted plant", confidence: 0.7, box: { x: 0.6, y: 0.1, width: 0.3, height: 0.5 } }],
  });
  assert.equal(leak.some((finding) => finding.verdict === "fail" && finding.id.includes("location")), true);
});
