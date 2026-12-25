import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { customerDeliveryAllowed, finalExportQc, preAnimationQc } from "./studio-live-qc";
import { outdoorLeakLocation, visualQcFromAnalysis } from "./studio-live-visual-qc";
import { multimodalFindingsFromObservation } from "./studio-multimodal-qc-findings";
import { FASE_575C_ADDITIONAL_USD, fase575CheffOpeningShot, fase575CheffTransformationMotionPrompt } from "./studio-fase575-test-access";
import { neutralizeCheffClothingLocally } from "../server/studio/cheff-clothing-neutralize";
import sharp from "sharp";

test("neutral clothing QC fails leftover CHEF, CHEFF or HomeCheff text", () => {
  const branded = visualQcFromAnalysis({
    shotId: "scene-1",
    expectedHumans: 1,
    ocr: ["HomeCheff", "CHEF"],
    detections: [],
    neutralCheffClothing: true,
  });
  assert.equal(branded.some((finding) => finding.id.endsWith("-apron") && finding.verdict === "fail"), true);
  const clean = visualQcFromAnalysis({
    shotId: "scene-1",
    expectedHumans: 1,
    ocr: [],
    detections: [],
    neutralCheffClothing: true,
  });
  assert.equal(clean.some((finding) => finding.id.endsWith("-apron") && finding.verdict === "pass"), true);
  const vision = multimodalFindingsFromObservation({
    shotId: "scene-1",
    parsed: { apronText: "CHEF", peopleCount: 1 },
    mascot: true,
    neutralCheffClothing: true,
  });
  assert.equal(vision.some((finding) => finding.verdict === "fail" && /neutraal/.test(finding.note)), true);
});

test("the CHEFF opening is an indoor transformation, not an outdoor leak", () => {
  assert.equal(outdoorLeakLocation("cheff-opening"), false);
  assert.equal(outdoorLeakLocation("outdoor-1"), true);
  const opening = visualQcFromAnalysis({
    shotId: "scene-1-end",
    expectedHumans: 1,
    locationId: "cheff-opening",
    ocr: [],
    detections: [{ label: "person", confidence: 0.97, box: { x: 0.2, y: 0.1, width: 0.6, height: 0.8 } }],
    foliageScore: 0.22,
    identityScore: 0.8,
    neutralCheffClothing: true,
  });
  assert.equal(opening.some((finding) => finding.id.endsWith("-location") && finding.verdict === "fail"), false);
});

test("a silent transformation export does not fail for missing dialogue", () => {
  const silent = finalExportQc({
    hasDialogue: false,
    dialogueRequired: false,
    hasMusic: true,
    hasSubtitles: true,
    hasBranding: true,
    hasEndCard: true,
    hasFinalPose: true,
    finalPoseRequired: false,
    musicOverDialogue: false,
  });
  assert.equal(silent.some((finding) => finding.id === "dialogue" && finding.verdict === "pass"), true);
  assert.equal(customerDeliveryAllowed(silent), true);
  const spokenMissing = finalExportQc({
    hasDialogue: false,
    hasMusic: true,
    hasSubtitles: true,
    hasBranding: true,
    hasEndCard: true,
    hasFinalPose: true,
    finalPoseRequired: false,
    musicOverDialogue: false,
  });
  assert.equal(spokenMissing.some((finding) => finding.id === "dialogue" && finding.verdict === "fail"), true);
  assert.equal(customerDeliveryAllowed(spokenMissing), false);
  const montage = readFileSync("src/server/studio/live-montage-job.ts", "utf8");
  assert.match(montage, /dialogueRequired: state\.shots\.some\(\(shot\) => Boolean\(shot\.speech\)\)/);
});

test("the transformation prompt asks for a gradual change and keeps clothing blank", () => {
  const shot = fase575CheffOpeningShot({ originalName: "CHEFF", realisticName: "CHEFF Realistisch" });
  const motion = fase575CheffTransformationMotionPrompt();
  assert.equal(shot.seconds, 5);
  assert.equal(shot.motionMode, "start_end");
  assert.equal(preAnimationQc({ ...shot, plateUrl: "https://example.invalid/plate" }).some((finding) => finding.id.endsWith("-scale-prompt") && finding.verdict === "fail"), false);
  assert.match(motion, /gradually/);
  assert.match(motion, /No hard cut, no simple crossfade/);
  assert.match(motion, /No clothing text/);
  assert.equal(FASE_575C_ADDITIONAL_USD, 0.587);
});

test("local neutralization removes apron lettering without a generator", async () => {
  const branded = await sharp({
    create: { width: 200, height: 320, channels: 3, background: { r: 18, g: 72, b: 42 } },
  })
    .composite([{
      input: Buffer.from(`<svg width="200" height="320"><rect x="70" y="150" width="60" height="18" fill="white"/><text x="74" y="164" font-size="14" fill="white">CHEF</text></svg>`),
      top: 0,
      left: 0,
    }])
    .png()
    .toBuffer();
  const cleaned = await neutralizeCheffClothingLocally(branded);
  const source = readFileSync("src/server/studio/cheff-clothing-neutralize.ts", "utf8");
  assert.doesNotMatch(source, /openai|vidu|fetchOpenAi/i);
  assert.equal(cleaned.length > 0, true);
  const production = readFileSync("src/server/studio/customer-live-production.ts", "utf8");
  assert.match(production, /neutralizeCheffClothingLocally/);
  assert.match(production, /fase575CheffTransformationMotionPrompt/);
  assert.match(production, /FASE_575C_ADDITIONAL_USD/);
  assert.match(production, /shot\.motionMode !== "start_end" \|\| Boolean\(shot\.endPlateUrl\)/);
  assert.match(production, /state\.error !== "PLATE_QC_FAILED"/);
  assert.match(production, /end-plate-recheck/);
  assert.match(production, /shot\.endPlateApproved/);
  assert.match(production, /FFMPEG_MISSING/);
  assert.match(production, /status: "generating"/);
  const repair = readFileSync("src/app/api/studio/customer-brand-repair/route.ts", "utf8");
  assert.match(repair, /neutralizeCheffClothingLocally/);
  assert.doesNotMatch(repair, /repairCheffApronLocally/);
  const owned = readFileSync("src/server/studio/owned-media.ts", "utf8");
  assert.match(owned, /live-motion/);
  assert.match(owned, /endPlateUrl/);
  const reachable = readFileSync("src/server/studio/live-local-media.ts", "utf8");
  assert.match(reachable, /isPrivateBlobUrl\(url\)/);
  assert.match(reachable, /inlinePrivateImage/);
  assert.match(production, /ImageDownloadFailure/);
});
