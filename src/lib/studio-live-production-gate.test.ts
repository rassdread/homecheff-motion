import assert from "node:assert/strict";
import test from "node:test";
import { liveProductionGate, spokenTextForbidden } from "./studio-live-production-gate";
import { planLiveShots } from "./studio-live-shot-plan";
import { adaptLiveShotDurations } from "@/server/studio/live-montage-job";

test("owner production does not charge HC and unpriced customer production stays blocked", () => {
  const owner = liveProductionGate({ email: "admin@homecheff.eu", role: "user", confirmed: true, catalogPriced: false });
  assert.equal(owner.allowed, true);
  assert.equal(owner.chargeHc, false);
  const customer = liveProductionGate({ email: "klant@example.com", role: "user", confirmed: true, catalogPriced: false });
  assert.equal(customer.allowed, false);
  assert.equal(customer.code, "PRICE_REQUIRED");
  const unconfirmed = liveProductionGate({ email: "admin@homecheff.eu", role: "user", confirmed: false, catalogPriced: false });
  assert.equal(unconfirmed.code, "CONFIRMATION_REQUIRED");
});

test("episode 3 live shots keep the approved lines and never speak the forbidden words", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  assert.equal(plan.shots.length, 10);
  assert.equal(plan.shots[2]?.speech, "Gisteren wel.");
  assert.equal(plan.shots[4]?.speaker, "Rasta");
  assert.equal(plan.shots[4]?.speech, "Er hingen er twintig…");
  assert.equal(plan.shots[5]?.speaker, null);
  assert.equal(plan.shots[5]?.speech, null);
  assert.equal(plan.shots[6]?.speaker, "Sergio");
  assert.equal(plan.shots[6]?.speech, "Ik weet met wie ik te maken heb…");
  assert.equal(plan.shots.some((shot) => shot.speaker === "CHEFF" && shot.speech), false);
  assert.equal(plan.shots[5]?.binding?.eating.includes("CHEFF"), true);
  assert.equal(plan.shots[6]?.binding?.eating.length, 0);
  assert.match(plan.shots[0]?.prompt ?? "", /palmate/);
  assert.equal(plan.shots.some((shot) => spokenTextForbidden(`${shot.speech ?? ""} ${shot.subtitle ?? ""}`)), false);
  assert.equal(plan.shots.find((shot) => shot.speaker === "Emma")?.lipsync, false);
  assert.equal(plan.catalogPriced, false);
});

test("a longer Emma voice-over lengthens the commercial close without cutting the spoken line", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const shots = plan.shots.map((shot) => shot.speaker === "Emma" ? { ...shot, speechSeconds: 8.4 } : { ...shot });
  const adapted = adaptLiveShotDurations(shots);
  const commercial = adapted.filter((shot) => shot.offScreen).reduce((total, shot) => total + shot.seconds, 0);
  assert.equal(commercial >= 8.4, true);
  assert.equal(adapted.find((shot) => shot.speaker === "Emma")?.lipsync, false);
});

test("a spoken line longer than the planned shot lengthens that shot instead of cutting the voice", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const shots = plan.shots.map((shot) => shot.speaker === "Sergio" ? { ...shot, speechSeconds: 4.2 } : { ...shot });
  const adapted = adaptLiveShotDurations(shots);
  assert.equal((adapted.find((shot) => shot.speaker === "Sergio")?.seconds ?? 0) >= 5, true);
});

test("Emma voice-over of 4.88 seconds stays inside the planned 22 second commercial window", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const shots = plan.shots.map((shot) => shot.speaker === "Emma" ? { ...shot, speechSeconds: 4.88 } : { ...shot });
  const adapted = adaptLiveShotDurations(shots);
  const total = adapted.reduce((sum, shot) => sum + shot.seconds, 0);
  assert.equal(total >= 22, true);
  assert.equal((adapted.find((shot) => shot.speaker === "Emma")?.seconds ?? 0) >= 3, true);
});
