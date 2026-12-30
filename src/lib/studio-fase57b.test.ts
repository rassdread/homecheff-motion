import assert from "node:assert/strict";
import test from "node:test";
import { applyFinalApproval, applyFirstApproval, mayStartMotionForCustomer, readyNotificationAllowed, saveForLater } from "./studio-live-approval";
import { dedupeNotifications, emailAllowed, notificationCopy, reminderDue, shouldSendReadyNotice } from "./studio-live-notifications";
import { canClaimJob, duplicatePaidCall, liveJobKey, liveProductionClaimData, resumeAfterInterruption } from "./studio-live-queue";
import { identityForNewEpisode, seriesAppliesToEpisode, seriesLibraryFromIdentity } from "./studio-series-library";
import { homecheffSeriesIdentity } from "./studio-series-identity";
import { classifyProviderEvent, localQcProductionCost } from "./studio-live-cost-ledger";
import { episode3PhaseBudgets, productionPriceScenarios, technicalHcAtMargin } from "./studio-live-phase-budget";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { isEpisode3Request, planLiveShots } from "./studio-live-shot-plan";
import { planTargetedRepair } from "./studio-live-repair";

test("motion stays blocked until the current preproduction version is approved", () => {
  const waiting = { status: "awaiting_first_approval", quoteHash: "q1", internalQcPassed: true };
  assert.equal(mayStartMotionForCustomer(waiting), false);
  const approved = applyFirstApproval(waiting, 2);
  assert.equal(approved.status, "animating");
  assert.equal(mayStartMotionForCustomer(approved), true);
  const saved = saveForLater(waiting);
  assert.equal(saved.savedForLater, true);
  const done = applyFinalApproval({ ...approved, status: "awaiting_final_approval", internalQcPassed: true }, 3);
  assert.equal(done.status, "completed");
});

test("ready notices stay off for incomplete or rejected work and retries do not duplicate", () => {
  assert.equal(shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: false, incomplete: true, rejected: false }), false);
  assert.equal(shouldSendReadyNotice({ kind: "final_ready", internalQcPassed: true, incomplete: false, rejected: true }), false);
  assert.equal(notificationCopy("preproduction_ready").title, "Je beelden en geluid staan klaar om te beoordelen.");
  assert.equal(notificationCopy("final_ready").title, "Je video staat klaar om te beoordelen.");
  const first = { id: "1", ownerId: "o", projectId: "p", kind: "preproduction_ready" as const, eventKey: "p:ready", title: "t", body: "b", href: "/", createdAt: "now", readAt: null, emailSimulated: true };
  const again = dedupeNotifications([first], first);
  assert.equal(again.created, false);
  assert.equal(emailAllowed({ emailNotifications: false, inAppNotifications: true, reminders: true, reminderHours: 24 }, "final_ready"), false);
  assert.equal(reminderDue({ waitingSince: new Date(Date.now() - 25 * 3600_000).toISOString(), reminderHours: 24 }), true);
  assert.equal(readyNotificationAllowed({ status: "needs_review", quoteHash: "q", internalQcPassed: false }, "preproduction"), false);
});

test("queue resume reopens a stale lock and a second paid start is treated as duplicate", () => {
  const stale = resumeAfterInterruption([{ id: "j1", ownerId: "o", projectId: "p", phase: "preproduction", status: "running", idempotencyKey: liveJobKey("p", "preproduction", "q"), lockedAt: new Date(Date.now() - 120_000).toISOString(), attempt: 1 }]);
  assert.equal(stale[0]?.status, "queued");
  assert.equal(canClaimJob({ job: stale[0]!, runningCount: 0, limit: 2 }), true);
  assert.equal(canClaimJob({ job: stale[0]!, runningCount: 2, limit: 2 }), false);
  assert.equal(duplicatePaidCall("task-1", true), true);
});

test("the first worker claim records one logical start; claiming a retry only refreshes the lock", () => {
  const firstTime = new Date("2026-12-29T10:00:00Z");
  const retryTime = new Date("2026-12-29T10:10:00Z");
  const first = liveProductionClaimData(0, firstTime);
  const retry = liveProductionClaimData(first.attempt, retryTime);
  assert.deepEqual(first, { status: "generating", attempt: 1, startedAt: firstTime, firstProductionStartedAt: firstTime });
  assert.deepEqual(retry, { status: "generating", attempt: 2, startedAt: retryTime });
  assert.equal({ ...first, ...retry }.firstProductionStartedAt, firstTime);
});

test("a new episode title still uses the stored series identity", () => {
  const stored = seriesLibraryFromIdentity(homecheffSeriesIdentity("owner-1"), ["ep1", "ep2"]);
  const identity = identityForNewEpisode({ stored, ownerId: "owner-1", fallbackTitle: "Zomerse oliebollen" });
  assert.equal(identity.characters.length, 4);
  assert.equal(seriesAppliesToEpisode({ stored, title: "Zomerse oliebollen", messages: ["Volgende aflevering met dezelfde personages."] }), true);
  const plan = planLiveShots({ messages: ["Bakker: De oven is klaar."], title: "Zomerse oliebollen", identity, characters: identity.characters.map((character) => ({ id: character.id, name: character.name })) });
  assert.equal(plan.title === "O DENNENBOOM", false);
  assert.equal(isEpisode3Request(["Volgende aflevering"], "Zomerse oliebollen"), false);
});

test("local production QC is not treated as free and completed jobs are charged or estimated", () => {
  assert.equal(localQcProductionCost(14).usd > 0, true);
  assert.equal(classifyProviderEvent({ status: "running", isEstimated: true }), "reserved");
  assert.equal(classifyProviderEvent({ status: "completed", isEstimated: false }), "charged");
  assert.equal(classifyProviderEvent({ status: "failed", isEstimated: true, rejected: true }), "rejected_generation");
});

test("phase budgets stay split and prices stay inactive", () => {
  const budget = episode3PhaseBudgets();
  assert.equal(budget.plates, 14);
  assert.equal(budget.newSpeechRecordings, 3);
  assert.equal(budget.phaseA.estimatedUsd > 0, true);
  assert.equal(budget.phaseB.viduCredits > 0, true);
  assert.equal(budget.phaseC.repairReserveUsd > 0, true);
  assert.equal(budget.paidVisionStarted, false);
  assert.equal(budget.pricesActivated, false);
  const prices = productionPriceScenarios();
  assert.equal(prices.prices.length, 4);
  assert.equal(prices.pricesActivated, false);
  assert.equal(technicalHcAtMargin(2.77, 0.65) > technicalHcAtMargin(2.77, 0.5), true);
});

test("visual QC can fail a CHEF apron and a miniature person without being told the defect name", () => {
  const findings = visualQcFromAnalysis({
    shotId: "frame-a",
    expectedHumans: 1,
    seriesScale: true,
    ocr: ["CHEF"],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.2, y: 0.4, width: 0.2, height: 0.28 } }],
    miniatureScore: 0.8,
  });
  assert.equal(findings.some((finding) => finding.verdict === "fail" && finding.id.includes("apron")), true);
  assert.equal(findings.some((finding) => finding.verdict === "fail" && finding.id.includes("scale")), true);
  const approvedTable = visualQcFromAnalysis({
    shotId: "approved-table",
    expectedHumans: 0,
    seriesScale: true,
    ocr: [],
    detections: [
      { label: "person", confidence: 0.91, box: { x: 0.2, y: 0.4, width: 0.2, height: 0.36 } },
      { label: "dining table", confidence: 0.76, box: { x: 0.1, y: 0.5, width: 0.6, height: 0.3 } },
    ],
    miniatureScore: 0.5,
  });
  assert.equal(approvedTable.some((finding) => finding.verdict === "fail"), false);
});

test("paid live generation stays off by default and plate failure plans a targeted repair", () => {
  assert.equal(paidLiveGenerationAllowed(), false);
  assert.equal(planTargetedRepair("Personages zijn te klein in beeld").pictureRegen, true);
});
