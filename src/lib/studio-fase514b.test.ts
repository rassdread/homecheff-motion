import assert from "node:assert/strict";
import test from "node:test";
import { evaluateVisemeReview, lipsyncStatusFromFindings } from "./studio-live-lipsync-timing";
import { applyLockedObjectPrompts, EPISODE_3_PAPER_BAG, inferLockedObjects, objectContinuityHoldsAcross, objectContinuityQc } from "./studio-live-object-continuity";
import { postLipsyncQc, preAnimationQc, preProductionQc } from "./studio-live-qc";
import { planLiveShots } from "./studio-live-shot-plan";
import { lipsyncAudioPadSeconds, speakerSliceCrop, speakerTightFaceCrop } from "./studio-live-speaker-binding";
import { brandContinuityQc, brandQcAllowsAutoPass, inferExpectedBrandMarks, looksGarbledBrand } from "./studio-live-brand-continuity";
import { finalExportQc } from "./studio-live-qc";

test("audio offset alone never passes lipsync visemes", () => {
  const findings = evaluateVisemeReview({
    shotId: "ep3-rasta",
    speaker: "Rasta",
    audioOffsetMs: 12,
  });
  assert.equal(findings.some((finding) => finding.verdict === "pass"), false);
  assert.equal(findings.some((finding) => finding.id.endsWith("-viseme-match") && finding.verdict === "needs_human"), true);
  assert.equal(lipsyncStatusFromFindings(findings), "UNVERIFIED");
  const qc = postLipsyncQc({
    id: "ep3-rasta",
    speaker: "Rasta",
    speech: "M'n kerstballen, man.",
    lipsync: true,
    characters: ["DESIGNER", "Rasta"],
    lipsyncUrl: "https://example.com/lipsync.mp4",
    prompt: "adult",
  }, { audioOffsetMs: 12, mouthMeasured: true });
  assert.equal(qc[0]?.verdict, "needs_human");
  assert.equal(qc.some((finding) => finding.id.endsWith("-viseme-match")), true);
  assert.equal(qc.every((finding) => finding.verdict !== "pass"), true);
});

test("exaggerated mouths, listener speech and leftover talking fail lipsync", () => {
  const exaggerated = postLipsyncQc({
    id: "ep3-rasta",
    speaker: "Rasta",
    speech: "M'n kerstballen, man.",
    lipsync: true,
    characters: ["DESIGNER", "Rasta"],
    lipsyncUrl: "https://example.com/lipsync.mp4",
    prompt: "adult",
  }, { exaggeratedMouth: true, listenerMouthMoved: true });
  assert.equal(exaggerated[0]?.verdict, "fail");
  const leftover = postLipsyncQc({
    id: "ep3-sergio",
    speaker: "Sergio",
    speech: "Ik ken m'n mensen.",
    lipsync: true,
    characters: ["Sergio", "CHEFF"],
    lipsyncUrl: "https://example.com/lipsync.mp4",
    prompt: "adult",
  }, { extraSpeechAfterLine: true, mouthClosedAfterSpeech: false });
  assert.equal(leftover.some((finding) => finding.verdict === "fail"), true);
});

test("episode 3 locks the same large brown paper bag into bag shots", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const bagShots = plan.shots.filter((shot) => /zak|bag|cheff-bag|sergio|final-pose|commercial-pack|commercial-stall/i.test(`${shot.id} ${shot.prompt}`));
  assert.equal(bagShots.length > 0, true);
  assert.equal(bagShots.every((shot) => shot.prompt.includes("Locked object paper-bag")), true);
  assert.equal(plan.shots.find((shot) => shot.id === "ep3-sergio")?.prompt.includes("brown kraft"), true);
  const missing = objectContinuityQc([{ id: "ep3-flashback-demy", prompt: "Demy behind the counter", characters: ["Demy"] }], [EPISODE_3_PAPER_BAG]);
  assert.equal(missing.some((finding) => finding.verdict === "fail"), true);
  const locked = applyLockedObjectPrompts([{ id: "ep3-flashback-demy", prompt: "Demy behind the counter", characters: ["Demy"] }], [EPISODE_3_PAPER_BAG]);
  assert.equal(locked[0]?.prompt.includes("Locked object paper-bag"), true);
  assert.equal(objectContinuityHoldsAcross(EPISODE_3_PAPER_BAG, { ...EPISODE_3_PAPER_BAG, color: "white" }), false);
});

test("lipsync uses a tight face crop and pads speech to the shot", () => {
  const slice = speakerSliceCrop({ width: 1024, height: 1536, speaker: "Rasta", characters: ["DESIGNER", "Rasta"] });
  const tight = speakerTightFaceCrop({ width: 1024, height: 1536, speaker: "Rasta", characters: ["DESIGNER", "Rasta"] });
  assert.ok(slice && tight);
  assert.equal(tight!.height < slice!.height, true);
  assert.equal(tight!.height >= 192, true);
  assert.equal(lipsyncAudioPadSeconds(1.35, 2), 2);
  const missing = preAnimationQc({
    id: "ep3-rasta",
    speaker: "Rasta",
    speech: "M'n kerstballen, man.",
    lipsync: true,
    characters: ["DESIGNER", "Rasta"],
    prompt: "adult human scale living room",
    plateUrl: "https://example.com/plate.jpg",
  });
  assert.equal(missing.some((finding) => finding.id.endsWith("-closed-mouth-source") && finding.verdict === "fail"), true);
  const planned = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" }).shots.find((shot) => shot.id === "ep3-rasta");
  assert.equal(planned?.prompt.includes("Source motion keeps every mouth closed"), true);
});

test("object continuity stays human review after the prompt lock", () => {
  const locked = applyLockedObjectPrompts(
    [{ id: "scene-1", prompt: "Klant pakt de zak.", characters: ["Klant"] }],
    inferLockedObjects("Klant pakt de zak."),
  );
  const findings = objectContinuityQc(locked, inferLockedObjects("Klant pakt de zak."));
  assert.equal(findings.some((finding) => finding.verdict === "pass"), false);
  assert.equal(findings.some((finding) => finding.verdict === "needs_human"), true);
  const plate = preAnimationQc({
    id: "ep3-flashback-demy",
    speaker: null,
    speech: null,
    lipsync: false,
    characters: ["Demy"],
    prompt: "adult human scale stall",
    plateUrl: "https://example.com/plate.jpg",
  });
  assert.equal(plate.some((finding) => finding.id.includes("paper-bag-lock") && finding.verdict === "fail"), true);
  const pre = preProductionQc({
    shots: [{ id: "ep3-flashback-demy", speaker: null, speech: null, lipsync: false, characters: ["Demy"], prompt: "Demy behind the counter" }],
    missingReferences: [],
    catalogPriced: true,
    ownerProduction: true,
  });
  assert.equal(pre.some((finding) => finding.id === "paper-bag-prompt-lock" && finding.verdict === "fail"), true);
  assert.equal(pre.some((finding) => finding.id === "brand-ocr" && finding.verdict !== "pass"), true);
});

test("unreadable or garbled brand names never auto-pass", () => {
  const marks = inferExpectedBrandMarks("Praxis Sweet & Salt Oliebollen", true);
  assert.equal(looksGarbledBrand("Praxtbe", marks[0]!), true);
  const unread = brandContinuityQc({ marks, ocrRan: true, ocrText: "", comparedToReference: null, distortionDetected: null });
  assert.equal(unread.some((finding) => finding.verdict === "pass"), false);
  assert.equal(brandQcAllowsAutoPass(unread), false);
  const garbled = brandContinuityQc({ marks, ocrRan: true, ocrText: "Praxtbe Oliebollen", comparedToReference: true, distortionDetected: true });
  assert.equal(garbled.some((finding) => finding.id === "brand-praxis-spelling" && finding.verdict === "fail"), true);
  assert.equal(garbled.some((finding) => finding.id === "brand-distortion" && finding.verdict === "fail"), true);
  const readable = brandContinuityQc({ marks, ocrRan: true, ocrText: "Praxis Sweet & Salt Oliebollen", comparedToReference: true, distortionDetected: false });
  assert.equal(readable.every((finding) => finding.verdict !== "pass"), true);
  const exported = finalExportQc({
    hasDialogue: true,
    hasMusic: true,
    hasSubtitles: true,
    hasBranding: true,
    hasEndCard: true,
    hasFinalPose: true,
    musicOverDialogue: false,
  });
  assert.equal(exported.some((finding) => finding.id === "brand-ocr" && finding.verdict !== "pass"), true);
  const outdoor = preAnimationQc({
    id: "ep3-flashback-stall",
    speaker: null,
    speech: null,
    lipsync: false,
    characters: ["Sergio"],
    prompt: "adult human scale stall bij de Praxis",
    plateUrl: "https://example.com/plate.jpg",
  });
  assert.equal(outdoor.some((finding) => finding.id.includes("brand-ocr") && finding.verdict !== "pass"), true);
});
