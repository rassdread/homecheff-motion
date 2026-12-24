import assert from "node:assert/strict";
import test from "node:test";
import { certification573bAllowed, liveProductionBudgetUsd } from "./studio-certification-573b";
import { certificationLocalPersistAllowed, isLiveLocalMediaUrl } from "@/server/studio/live-local-media";
import { liveProductionGate } from "./studio-live-production-gate";
import { planCharacterStyleConversion } from "./studio-character-style-conversion";
import { planLiveShots } from "./studio-live-shot-plan";
import { quoteMotion1080p, quoteViduLipsync } from "./studio-2-customer-prices";
import { resolveLiveVoice } from "./studio-live-voice";
import { outdoorLeakLocation, visualQcFromAnalysis } from "./studio-live-visual-qc";
import { unexpectedSilences } from "./studio-live-silence";
import { mayStartMotion, preAnimationQc } from "./studio-live-qc";
import { applyFirstApproval, mayStartMotionForCustomer } from "./studio-live-approval";

test("isolated certification stays closed without the local flag and never prices 1080p", () => {
  assert.equal(certification573bAllowed("steve@homecheff.eu"), false);
  assert.equal(liveProductionBudgetUsd("steve@homecheff.eu"), 1.1714);
  assert.equal(quoteMotion1080p(5).catalogHc, null);
  assert.equal(quoteViduLipsync(5).catalogHc, null);
  const blocked = liveProductionGate({ email: "steve@homecheff.eu", role: "user", confirmed: true, catalogPriced: false });
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) assert.equal(blocked.code, "PRICE_REQUIRED");
});

test("a photoreal commercial request becomes three scenes with the named character", () => {
  const plan = planLiveShots({
    messages: ["Maak een fotorealistische commercial van 15 seconden voor HomeCheff. CHEFF presenteert verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16."],
    characters: [{ id: "cheff", name: "CHEFF" }],
  });
  assert.equal(plan.shots.length, 3);
  assert.equal(plan.shots.every((shot) => shot.characters.includes("CHEFF")), true);
  assert.equal(plan.shots.some((shot) => shot.lipsync && shot.speaker === "CHEFF"), true);
  assert.equal(plan.shots.some((shot) => /Maak een fotorealistische commercial/.test(shot.speech ?? "")), false);
  assert.equal(plan.shots[0]?.locationId?.startsWith("outdoor-"), true);
  assert.match(plan.shots[0]?.prompt ?? "", /Only these people/);
  assert.match(plan.shots[0]?.prompt ?? "", /vegetable garden/);
  assert.equal(plan.catalogPriced, false);
  const followUp = planLiveShots({
    messages: [
      "Maak een fotorealistische commercial van 15 seconden voor HomeCheff. CHEFF presenteert verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16.",
      "Laat CHEFF op de eindkaart de mond dichthouden. Hij mag daar niet praten.",
    ],
    characters: [{ id: "cheff", name: "CHEFF" }],
  });
  assert.equal(followUp.shots.length, 3);
  assert.equal(followUp.shots[0]?.prompt, plan.shots[0]?.prompt);
  assert.equal(followUp.shots[1]?.prompt, plan.shots[1]?.prompt);
  assert.match(followUp.shots[2]?.prompt ?? "", /Keep the mouth fully closed/);
});

test("local certification persist stays closed without the isolated flag", () => {
  assert.equal(certificationLocalPersistAllowed(), false);
  assert.equal(isLiveLocalMediaUrl("/api/studio/live-local-media/owner/abcd"), true);
  assert.equal(isLiveLocalMediaUrl("https://example.com/file.mp4"), false);
});

test("a realistic series variant keeps the original character voice", () => {
  assert.equal(
    resolveLiveVoice({ speaker: "CHEFF Realistisch", ownerEmail: "steve@homecheff.eu" }).voiceId,
    resolveLiveVoice({ speaker: "CHEFF", ownerEmail: "steve@homecheff.eu" }).voiceId,
  );
});

test("an end card is not judged as an outdoor location leak", () => {
  assert.equal(outdoorLeakLocation("scene-location-3"), false);
  assert.equal(outdoorLeakLocation("outdoor-1"), true);
  assert.equal(outdoorLeakLocation("product-closeup"), true);
  const endCard = visualQcFromAnalysis({
    shotId: "scene-3",
    expectedHumans: 1,
    locationId: "scene-location-3",
    ocr: ["HomeCheff"],
    detections: [{ label: "person", confidence: 0.97, box: { x: 0.2, y: 0.2, width: 0.6, height: 0.76 } }],
    foliageScore: 0.19,
    characters: ["CHEFF Realistisch"],
  });
  assert.equal(endCard.some((finding) => finding.id.includes("location") && finding.verdict === "fail"), false);
  const closeup = visualQcFromAnalysis({
    shotId: "blind-d",
    expectedHumans: 0,
    locationId: "product-closeup",
    ocr: [],
    detections: [],
    foliageScore: 0.22,
  });
  assert.equal(closeup.some((finding) => finding.id.includes("location") && finding.verdict === "fail"), true);
});

test("a hold after a spoken line may continue into a silent end card", () => {
  const windows = [{ start: 6.73, end: 15.10, duration: 8.37 }];
  assert.equal(unexpectedSilences({
    windows,
    durationSeconds: 15.10,
    directed: [
      { start: 6.54, end: 10.25, reason: "hold-after-line" },
      { start: 9.88, end: 15.30, reason: "silent-shot" },
    ],
  }).length, 0);
});

test("customer first approval is the look-check that may start motion", () => {
  const findings = preAnimationQc({
    id: "scene-1",
    speaker: "CHEFF Realistisch",
    speech: "Dit komt vers uit eigen tuin.",
    lipsync: true,
    characters: ["CHEFF Realistisch"],
    prompt: "Adult believable scale. Source motion keeps every mouth closed.",
    plateUrl: "/api/studio/live-local-media/owner/plate",
  });
  assert.equal(mayStartMotion(findings), false);
  const approved = applyFirstApproval({ status: "awaiting_first_approval", quoteHash: "q", internalQcPassed: false, qcNeedsReview: true }, 1);
  assert.equal(mayStartMotionForCustomer(approved), true);
  assert.equal(mayStartMotion(findings, mayStartMotionForCustomer(approved)), true);
});

test("certification may prepare a new protected variant without replacing the original", () => {
  const blocked = planCharacterStyleConversion({ message: "Maak een realistische versie van Cheff.", characterName: "Cheff" });
  assert.match(blocked.blockedReason ?? "", /beschermde seriepersonage/);
  const allowed = planCharacterStyleConversion({
    message: "Maak een realistische versie van Cheff.",
    characterName: "Cheff",
    allowProtectedVariant: true,
  });
  assert.equal(allowed.originalVersionPreserved, true);
  assert.match(allowed.blockedReason ?? "", /nieuwe realistische variant/);
});
