import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { brandRepairChatReply, cheffApronBrandFindings, confirmFilmDurationReply, transformationClipCostEstimate } from "./studio-cheff-brand";
import { CHAT_ADD_KINDS, localVideoAnalysisReply, requestsLocalMontage } from "./studio-chat-media";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { clothingQcFromOcr, selectOutfit } from "./studio-live-clothing";
import { planLocalFirstRepair } from "./studio-live-repair";
import { fase575CheffOpeningShot } from "./studio-fase575-test-access";
import { draftFromConversation } from "./studio-chat-production-draft";

test("authorized CHEFF portraits keep QC on when they show CHEF", () => {
  const findings = cheffApronBrandFindings({
    shotId: "scene-1",
    plateText: "HomeCheff CHEF",
    authorizedReferenceText: "HomeCheff CHEF",
  });
  assert.equal(findings.some((finding) => finding.verdict === "fail"), false);
  assert.equal(findings.some((finding) => finding.verdict === "needs_human" && /CHEF/.test(finding.note)), true);
  const mismatch = visualQcFromAnalysis({
    shotId: "scene-1",
    expectedHumans: 1,
    ocr: ["HomeCheff", "CHEF"],
    detections: [],
    authorizedApronText: "HomeCheff CHEFF",
  });
  assert.equal(mismatch.some((finding) => finding.id.endsWith("-apron") && finding.verdict === "fail"), true);
  const work = selectOutfit("CHEFF", { brandedClothing: true, customerInstruction: "werkschort" });
  const matched = clothingQcFromOcr({
    shotId: "scene-1",
    ocr: ["HomeCheff", "CHEF"],
    characters: ["CHEFF"],
    choices: work ? [work] : [],
    authorizedApronText: "HomeCheff CHEF",
  });
  assert.equal(matched.some((finding) => finding.verdict === "fail" && /CHEF/.test(finding.note)), false);
});

test("misspelled HomeCheff still fails and local repair stays first", () => {
  const findings = cheffApronBrandFindings({
    shotId: "scene-1",
    plateText: "HomeChef CHEF",
    authorizedReferenceText: "HomeCheff CHEF",
  });
  assert.equal(findings.some((finding) => finding.id.endsWith("-wordmark") && finding.verdict === "fail"), true);
  assert.equal(planLocalFirstRepair({ defect: "Het schort toont CHEF in plaats van CHEFF." }).step, "local_image_correction");
  const reply = brandRepairChatReply({
    plateText: "HomeCheff CHEF",
    authorizedReferenceText: "HomeCheff CHEF",
    localRepairPossible: true,
    paidRegenHc: 12,
  });
  assert.match(reply, /Lokaal herstel is mogelijk/);
  assert.match(reply, /alleen na jouw toestemming/);
  assert.match(reply, /controle blijft aan/);
});

test("opening prompt keeps a blank apron and does not ask the generator to design a brand name", () => {
  const shot = fase575CheffOpeningShot({ originalName: "CHEFF", realisticName: "CHEFF Realistisch" });
  assert.match(shot.prompt, /blank green apron/);
  assert.match(shot.prompt, /no clothing text/);
  assert.doesNotMatch(shot.prompt, /authorized apron branding/);
});

test("film duration stays about 45 seconds when the opening fragment is 5 seconds", () => {
  const draft = draftFromConversation([
    "De film duurt ongeveer 45 seconden.",
    "Het openingsfragment duurt 5 seconden.",
  ]);
  assert.equal(draft.durationSeconds, 45);
  assert.match(confirmFilmDurationReply(), /45 seconden/);
});

test("chat add menu covers multimedia and local analysis stays unpaid", () => {
  assert.deepEqual(CHAT_ADD_KINDS.map((kind) => kind.id), ["photos", "videos", "audio", "characters", "library", "brand"]);
  const reply = localVideoAnalysisReply([{
    assetId: "a1",
    fileName: "clip.mp4",
    durationSeconds: 4.2,
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    hasAudio: true,
    subtitleStreams: 0,
    shots: [{ start: 0, end: 4.2 }],
    labels: ["person"],
    chargedHc: 0,
    semanticStatus: "not_offered",
  }]);
  assert.match(reply, /0 HC/);
  assert.match(reply, /behouden, veranderen of opnieuw produceren/);
  assert.equal(requestsLocalMontage("Voeg deze bestaande fragmenten samen en exporteer de film."), true);
  const proposal = readFileSync("src/app/studio/app/proposal/page.tsx", "utf8");
  assert.match(proposal, /StudioChatAddMenu/);
  assert.match(proposal, /placeTurnReply/);
  assert.match(proposal, /nextReplies\[turnIndex\] = reply/);
  assert.doesNotMatch(proposal, /Foto's toevoegen/);
  const addMenu = readFileSync("src/components/studio-2/studio-chat-add-menu.tsx", "utf8");
  assert.match(addMenu, /REFERENCE_ONLY/);
  assert.match(addMenu, /browserDuration/);
  const ingest = readFileSync("src/server/studio/studio-2-media-store.ts", "utf8");
  assert.match(ingest, /blob_manifest/);
  assert.match(ingest, /persistLiveProductionBytes/);
  const montage = readFileSync("src/server/studio/chat-media-montage.ts", "utf8");
  assert.match(montage, /requestWorkerReuseMedia/);
  assert.match(montage, /production\/\$\{input.ownerId\}/);
  assert.match(montage, /\/api\/studio\/library\/media\/\$\{asset.id\}/);
});

test("transformation clip estimate reuses the start plate and does not debit HC", () => {
  const estimate = transformationClipCostEstimate();
  assert.equal(estimate.reuseStartPlate, true);
  assert.equal(estimate.motionUsd, 0.325);
  assert.equal(estimate.chargeHc, false);
  assert.equal(estimate.catalogHc1080p, null);
  assert.equal(estimate.worstCaseUsd < 2.5, true);
});
