import assert from "node:assert/strict";
import test from "node:test";
import { addKnownCosts, budgetAllows, customerChargeForInternalRepair, qcBreakEvenUsd } from "./studio-live-cost-guard";
import { episode3RevisedBudget } from "./studio-live-episode3-budget";
import { plateQcBlocksMotion, plateQcFromObservation } from "./studio-live-plate-qc";
import { mayStartMotion, preAnimationQc } from "./studio-live-qc";
import { planGenericLiveShots } from "./studio-live-generic-plan";
import { resolveLiveVoice } from "./studio-live-voice";
import { bindShotReferences } from "./studio-live-references";

test("unknown cost is never treated as zero", () => {
  const sum = addKnownCosts([
    { usd: 0.04, certainty: "estimated" },
    { usd: null, certainty: "unknown" },
  ]);
  assert.equal(sum.usd, 0.04);
  assert.equal(sum.unknownCount, 1);
  assert.equal(budgetAllows({ spentUsd: 0.1, reservedUsd: 0, nextUsd: null, budgetUsd: 8 }).allowed, false);
  assert.equal(customerChargeForInternalRepair(), 0);
});

test("a paid call stops when the internal budget would be exceeded", () => {
  assert.equal(budgetAllows({ spentUsd: 7.6, reservedUsd: 0.3, nextUsd: 0.2, budgetUsd: 8 }).allowed, false);
  assert.equal(budgetAllows({ spentUsd: 1, reservedUsd: 0, nextUsd: 0.2, budgetUsd: 8 }).allowed, true);
  assert.equal(qcBreakEvenUsd({ avoidedRepairUsd: 0.4, qcUsd: 0.08 }).advantageous, true);
});

test("local plate QC fails a CHEF apron and blocks motion", () => {
  const findings = plateQcFromObservation({
    shotId: "ep3-cheff",
    expectedHumans: 1,
    seriesScale: true,
    observation: {
      ocr: ["HomeCheff", "CHEF"],
      faces: [],
      humans: [{ x: 0.1, y: 0.1, width: 0.5, height: 0.8 }],
      hands: [],
    },
  });
  assert.equal(findings.some((finding) => finding.verdict === "fail" && finding.id.includes("apron")), true);
  assert.equal(plateQcBlocksMotion(findings), true);
});

test("motion stays blocked while plate identity still needs a human look", () => {
  const findings = preAnimationQc({
    id: "s1",
    speaker: "Bakker",
    speech: "Hallo",
    lipsync: true,
    characters: ["Bakker"],
    prompt: "adult human scale bakery. Source motion keeps every mouth closed.",
    plateUrl: "https://example.com/plate.jpg",
  });
  assert.equal(mayStartMotion(findings), false);
  assert.equal(mayStartMotion(findings, true), true);
});

test("generic planning does not invent extra characters or a HomeCheff stall", () => {
  const plan = planGenericLiveShots({
    messages: ["Bakker: De oven is klaar.", "Klant: Dan neem ik het brood."],
    characters: [{ id: "baker", name: "Bakker" }, { id: "guest", name: "Klant" }, { id: "extra", name: "Bezorger" }],
  });
  assert.equal(plan.shots[0]?.characters.includes("Bezorger"), false);
  assert.equal(plan.shots[0]?.characters.includes("Bakker"), true);
});

test("HomeCheff voices stay exact and other customers keep their own library voice", () => {
  assert.equal(resolveLiveVoice({ speaker: "Rasta", ownerEmail: "admin@homecheff.eu" }).settings.stability, 0.3);
  assert.equal(resolveLiveVoice({ speaker: "Rasta", ownerEmail: "admin@homecheff.eu" }).modelId, "eleven_v4");
  assert.equal(resolveLiveVoice({ speaker: "CHEFF", ownerEmail: "admin@homecheff.eu" }).settings.stability, 0.55);
  assert.throws(() => resolveLiveVoice({ speaker: "Rasta-achtig", ownerEmail: "admin@homecheff.eu" }), /VOICE_REQUIRED/);
  assert.equal(resolveLiveVoice({
    speaker: "Bakker",
    ownerEmail: "bakker@example.com",
    libraryVoices: [{ name: "Bakker", voiceId: "voice-baker" }],
  }).voiceId, "voice-baker");
});

test("a missing required reference is not replaced by another customer asset", () => {
  const bound = bindShotReferences({
    ownerId: "owner-1",
    need: { shotId: "s1", requiredIds: ["need-1"], optionalIds: [], visibleCharacterIds: ["need-1"], speakerId: "need-1", locationId: "loc-1", productIds: [] },
    library: [{ id: "other", ownerId: "owner-2", name: "Bakker", kind: "character", url: "https://example.com/other.jpg" }],
  });
  assert.equal(bound.ok, false);
});

test("episode 3 revised budget counts fourteen new plates and no free reuse of current shots", () => {
  const budget = episode3RevisedBudget();
  assert.equal(budget.shots.length, 14);
  assert.equal(budget.newImages, 14);
  assert.equal(budget.reusableShots, 0);
  assert.equal(budget.previousEstimateViduCredits, 471);
  assert.equal(budget.revisedViduCredits > 471, true);
  assert.equal(budget.newSpeech, 3);
});
