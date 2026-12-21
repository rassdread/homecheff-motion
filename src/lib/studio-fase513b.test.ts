import assert from "node:assert/strict";
import test from "node:test";
import { adaptLiveShotDurations, snapShotSecondsToFrames } from "@/server/studio/live-montage-job";
import { applyLiveConversationDirection, conversationCoverageQc } from "./studio-live-conversation-director";
import { planGenericLiveShots } from "./studio-live-generic-plan";
import { evaluateLipsyncTiming, lipsyncStatusFromFindings, LIPSYNC_MAX_OFFSET_MS } from "./studio-live-lipsync-timing";
import { postLipsyncQc, preProductionQc } from "./studio-live-qc";
import { customerMediaUrl, studioPrivateBlobStoreRequired } from "./studio-private-media";
import { planLiveShots } from "./studio-live-shot-plan";

test("exact leave duration keeps the forward walk and drops the turn", () => {
  assert.equal(snapShotSecondsToFrames(41 / 24), 41 / 24);
  const adapted = adaptLiveShotDurations([{
    id: "ep3-flashback-leave",
    seconds: 41 / 24,
    speaker: null,
    speech: null,
    subtitle: null,
    lipsync: false,
    offScreen: true,
    prompt: "leave",
    characters: ["Sergio"],
  }], { preserveExactSeconds: true });
  assert.equal(adapted[0]?.seconds, 41 / 24);
  const rounded = adaptLiveShotDurations([{
    id: "ep3-flashback-leave",
    seconds: 41 / 24,
    speaker: null,
    speech: null,
    subtitle: null,
    lipsync: false,
    offScreen: true,
    prompt: "leave",
    characters: ["Sergio"],
  }]);
  assert.equal(rounded[0]?.seconds, 2);
});

test("lipsync qc never passes on mouth presence alone", () => {
  const missingMeasure = postLipsyncQc({
    id: "ep3-rasta",
    speaker: "Rasta",
    speech: "M'n kerstballen, man.",
    lipsync: true,
    characters: ["Rasta"],
    lipsyncUrl: "https://example.com/lipsync.mp4",
    prompt: "adult",
  });
  assert.equal(missingMeasure[0]?.verdict, "needs_human");
  const late = postLipsyncQc({
    id: "ep3-sergio",
    speaker: "Sergio",
    speech: "Ik ken m'n mensen.",
    lipsync: true,
    characters: ["Sergio"],
    lipsyncUrl: "https://example.com/lipsync.mp4",
    prompt: "adult",
  }, { audioOffsetMs: 144 });
  assert.equal(late[0]?.verdict, "fail");
  const findings = evaluateLipsyncTiming({
    shotId: "ep3-plant",
    speaker: "DESIGNER",
    plannedStartSeconds: 0,
    measuredSpeechStartSeconds: 0.02,
  });
  assert.equal(findings[0]?.verdict, "pass");
  assert.equal(findings[1]?.verdict, "needs_human");
  assert.equal(lipsyncStatusFromFindings(findings), "PARTIAL");
  assert.equal(LIPSYNC_MAX_OFFSET_MS > 83 && LIPSYNC_MAX_OFFSET_MS < 84, true);
});

test("conversation direction keeps partners visible and lipsync on the speaker", () => {
  const plan = planGenericLiveShots({
    messages: ["Bakker: Vers brood.", "Klant: Graag."],
    characters: [{ id: "1", name: "Bakker" }, { id: "2", name: "Klant" }],
  });
  assert.equal(plan.shots[0]?.characters.includes("Bakker"), true);
  assert.equal(plan.shots[0]?.characters.includes("Klant"), true);
  assert.equal(plan.shots[1]?.characters.includes("Bakker"), true);
  assert.equal(plan.shots[0]?.lipsync, true);
  assert.equal(plan.shots[1]?.speaker, "Klant");
  const directed = applyLiveConversationDirection(plan.shots, ["Bakker", "Klant"]);
  assert.equal(directed[0]?.coverage, "two_shot");
  assert.equal(directed[0]?.blocking?.[0]?.position, "left");
  assert.equal(directed[1]?.blocking?.[1]?.position, "right");
  assert.equal(conversationCoverageQc(directed)[0]?.verdict, "needs_human");
});

test("preproduction coverage stays human review and never invents a pass", () => {
  const isolated = preProductionQc({
    shots: [{ id: "s1", speaker: "Bakker", speech: "Hallo", lipsync: true, characters: ["Bakker"], prompt: "bakkerij" }],
    missingReferences: [],
    catalogPriced: true,
    ownerProduction: false,
  });
  assert.equal(isolated.some((finding) => finding.id === "conversation-coverage" && finding.verdict === "pass"), false);
});

test("customer playback uses the authenticated media route", () => {
  assert.equal(customerMediaUrl("proj", 24), "/api/studio/creative-production/media?projectId=proj&version=24");
  assert.equal(studioPrivateBlobStoreRequired("Vercel Blob: Cannot use private access on a public store. The store must be configured with private access."), true);
});

test("episode 3 keeps the approved single-character dialogue plates", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  assert.deepEqual(plan.shots.find((shot) => shot.id === "ep3-count")?.characters, ["DESIGNER"]);
  assert.deepEqual(plan.shots.find((shot) => shot.id === "ep3-plant")?.characters, ["DESIGNER", "Rasta"]);
});
