import assert from "node:assert/strict";
import test from "node:test";
import { musicDurationWarning, planStandaloneMusicExtension } from "./studio-live-music-extend";
import { parseSilenceDetect, unexpectedSilences } from "./studio-live-silence";
import { cascadeQc, needsHumanNeverApproves, recurringQcCost } from "./studio-live-qc-cascade";
import { hideSubtitleOnEndCard, SERIES_FINISH_V73 } from "./studio-live-series-finish";
import { planShortSocialCut } from "./studio-live-short-cut";
import { fase57dCostModel, knownUsd } from "./studio-live-cost-split";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { reviewHref } from "./studio-live-notifications";
import { localOwnerReviewPageAllowed } from "./studio-2-access";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { clothingQcFromOcr, episode3ChristmasVisitChoices, parseCustomerClothingInstruction, selectOutfit } from "./studio-live-clothing";
import { planLiveShots } from "./studio-live-shot-plan";

test("standalone music may be extended and TikTok music may not", () => {
  const allowed = planStandaloneMusicExtension({ source: "ai_generated", sourceSeconds: 27.01, targetSeconds: 38.04 });
  const blocked = planStandaloneMusicExtension({ source: "tiktok_cml", sourceSeconds: 22.37, targetSeconds: 38.04 });
  assert.equal(allowed.needed, true);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.pitchChange, false);
  assert.equal(allowed.tempoChange, false);
  assert.equal(blocked.allowed, false);
  const warning = musicDurationWarning({ clipSeconds: 22.37, videoSeconds: 38.04, source: "tiktok_cml" });
  assert.equal(warning.shorter, true);
});

test("unexpected silence is detected and a directed pause stays allowed", () => {
  const windows = parseSilenceDetect("silence_start: 27.01\nsilence_end: 32.50 | silence_duration: 5.49\n");
  assert.equal(unexpectedSilences({ windows, durationSeconds: 38.04 }).length, 1);
  assert.equal(unexpectedSilences({
    windows,
    durationSeconds: 38.04,
    directed: [{ start: 27, end: 33, reason: "comic" }],
  }).length, 0);
  const turnGap = parseSilenceDetect("silence_start: 2.10\nsilence_end: 2.57 | silence_duration: 0.47\n");
  assert.equal(unexpectedSilences({ windows: turnGap, durationSeconds: 5 }).length, 1);
  assert.equal(unexpectedSilences({
    windows: turnGap,
    durationSeconds: 5,
    directed: [{ start: 1.97, end: 2.82, reason: "dialogue-turn-gap" }],
  }).length, 0);
});

test("needs_human never auto-approves and recurring QC excludes the blind set", () => {
  const findings = [{ id: "x-expression", verdict: "needs_human" as const, note: "kijkcontrole" }];
  assert.equal(needsHumanNeverApproves(findings), true);
  const cascade = cascadeQc({ local: findings, allowPaid: false });
  assert.equal(cascade.autoApproved, false);
  assert.equal(cascade.nextAction, "human_review");
  assert.equal(recurringQcCost({ images: 14 }).blindSetIncluded, false);
});

test("end-card subtitles are clipped and commercial layers stay configurable", () => {
  assert.equal(hideSubtitleOnEndCard({ start: 35.8, end: 37.2 }, 35.04), null);
  assert.equal(SERIES_FINISH_V73.layers.length, 4);
  assert.equal(SERIES_FINISH_V73.commercialCards[0]?.lines[0], "Zelf gekookt, gemaakt of gekweekt?");
});

test("short social cut keeps the full episode", () => {
  const plan = planShortSocialCut({
    shots: [
      { id: "ep3-plant", seconds: 4 },
      { id: "ep3-oliebollen", seconds: 4 },
      { id: "ep3-rasta-twenty", seconds: 4 },
      { id: "ep3-cheff", seconds: 3 },
      { id: "ep3-commercial-1", seconds: 4 },
      { id: "ep3-final-pose", seconds: 3 },
    ],
  });
  assert.equal(plan.fullEpisodeKept, true);
});

test("unknown costs stay unknown and prices stay inactive", () => {
  const model = fase57dCostModel({
    phaseAEstimatedUsd: 0.9845,
    plateUsd: 0.56,
    speechUsd: 0.09,
    musicUsd: 0.12,
    localQcUsd: 0.0252,
    infraUsd: 0.012,
    multimodalUsd: 0.18,
    blindSetUsd: 0.144,
    laterInspectUsd: 0.024,
    phaseBUsd: 2.4,
    repairReserveUsd: 1.2,
  });
  assert.equal(model.development[0]?.certainty, "unknown");
  assert.equal(knownUsd(model.development).unknown > 0, true);
  assert.equal(model.prices.every((row) => row.pricesActivated === false), true);
  assert.equal(model.blindSetExcludedFromRecurring, true);
});

test("baked plate text and outdoor foliage fail without being told the defect name", () => {
  const baked = visualQcFromAnalysis({
    shotId: "blind-c",
    expectedHumans: 1,
    ocr: ["O", "DENNENBOOM", "Aflevering", "3"],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.1, y: 0.2, width: 0.3, height: 0.6 } }],
    plateOcr: true,
  });
  assert.equal(baked.some((finding) => finding.id.includes("baked-text") && finding.verdict === "fail"), true);
  const leak = visualQcFromAnalysis({
    shotId: "blind-d",
    expectedHumans: 0,
    locationId: "product-closeup",
    ocr: [],
    detections: [],
    foliageScore: 0.22,
  });
  assert.equal(leak.some((finding) => finding.id.includes("location") && finding.verdict === "fail"), true);
});

test("review links carry the current version and paid motion stays closed", () => {
  assert.match(reviewHref("proj", "tok", "preproduction_ready", 8), /version=8/);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
  assert.equal(paidLiveGenerationAllowed("lipsync"), false);
});

test("local signed review pages open without a session and production hosts stay closed", () => {
  assert.equal(localOwnerReviewPageAllowed({
    pathname: "/studio/app/projects/proj/review",
    search: "?stage=preproduction&token=tok&version=8",
    host: "localhost:3010",
  }), true);
  assert.equal(localOwnerReviewPageAllowed({
    pathname: "/studio/app/projects/proj/review",
    search: "?stage=preproduction&token=tok&version=8",
    host: "studio.homecheff.eu",
  }), false);
  assert.equal(localOwnerReviewPageAllowed({
    pathname: "/studio/app/projects/proj/review",
    search: "?stage=preproduction&token=tok",
    host: "localhost:3010",
    vercel: "1",
  }), false);
  assert.equal(localOwnerReviewPageAllowed({
    pathname: "/studio/app/projects/proj",
    search: "?token=tok",
    host: "localhost:3010",
  }), false);
});

test("visit clothing stays separate from work identity and logos are rejected", () => {
  const visit = selectOutfit("DESIGNER", { occasion: "christmas visit", activity: "visiting", customerInstruction: "DESIGNER komt op kerstbezoek en is niet aan het werk." });
  assert.equal(episode3ChristmasVisitChoices()[0]?.outfitId, "designer-christmas-visit");
  assert.equal(visit?.outfitId, "designer-christmas-visit");
  assert.equal(visit?.branded, false);
  assert.match(visit?.garments ?? "", /knitted sweater/);
  const work = selectOutfit("DESIGNER", { occasion: "work", customerInstruction: "DESIGNER is aan het werk in werkkleding" });
  assert.equal(work?.outfitId, "designer-work");
  assert.equal(parseCustomerClothingInstruction("personages zonder branding").brandedClothing, false);
  const findings = clothingQcFromOcr({ shotId: "ep3-count", ocr: ["HomeChet", "DESIGNE!"], characters: ["DESIGNER"], choices: episode3ChristmasVisitChoices() });
  assert.equal(findings.some((finding) => finding.id.includes("clothing-logo") && finding.verdict === "fail"), true);
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  assert.match(plan.shots.find((shot) => shot.id === "ep3-plant")?.prompt ?? "", /not working/);
  assert.match(plan.shots.find((shot) => shot.id === "ep3-plant")?.prompt ?? "", /knitted sweater/);
  assert.doesNotMatch(plan.shots.find((shot) => shot.id === "ep3-plant")?.prompt ?? "", /DESIGNER holds paint palette/);
});
