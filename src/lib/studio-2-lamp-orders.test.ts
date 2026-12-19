import assert from "node:assert/strict";
import test from "node:test";
import { interpretationRoute, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { fulfillDynamicOrder } from "@/lib/studio-2-dynamic-execution";
import { lampOverlapTimeline, preliminaryShotBudget, recommendedLampBudget, recommendedLampOrders } from "@/lib/studio-2-lamp-orders";
import { productionContentHash } from "@/lib/studio-2-production-order";
import type { ProductionApproval } from "@/lib/studio-2-production-approval";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";

test("the vidu list rate is 13 credits a second and lipsync is one block per five seconds", () => {
  assert.equal(q3Turbo1080Quote(1).usd, 0.065);
  assert.equal(q3Turbo1080Quote(1).credits, 13);
  assert.equal(viduLipsyncQuote(5).usd, 0.1);
  assert.equal(viduLipsyncQuote(5).blocks, 1);
  assert.equal(viduLipsyncQuote(6).blocks, 2);
});

test("the earlier three totals add up and are not the order list", () => {
  const earlier = preliminaryShotBudget();
  assert.ok(Math.abs(earlier.efficient - 2.25847) < 0.00002);
  assert.ok(Math.abs(earlier.recommended - 3.28417) < 0.00002);
  assert.ok(Math.abs(earlier.extended - 5.13537) < 0.00002);
  const budget = recommendedLampBudget();
  assert.ok(budget.motionRequests > 6);
  assert.equal(budget.dialogueLines, 10);
  assert.equal(budget.lipsyncRequests, 10);
  assert.equal(budget.hcPrice, null);
  assert.ok(budget.totalUsd > earlier.recommended);
  const orders = recommendedLampOrders();
  assert.equal(orders.some((order) => order.id === "product-plate" && order.status === "blocked"), true);
  assert.equal(orders.filter((order) => order.kind === "motion").every((order) => order.resolution === "1080p"), true);
});

test("the overlap is an estimate and is not a measured duration", () => {
  const timeline = lampOverlapTimeline();
  assert.equal(timeline.measuredDurationSeconds, null);
  assert.ok(timeline.estimatedDurationSeconds > 40);
  const bow = timeline.cues.find((cue) => cue.id === "bow");
  const punch = timeline.cues.find((cue) => cue.id === "no");
  assert.ok(bow && punch && bow.end <= punch.start + 0.05);
  assert.ok(timeline.cues.some((cue) => cue.id === "heels" && cue.start < 5));
});

test("an approved customer sentence reaches a simulated payload and does not send", () => {
  const message = "Geef mijn presentator een rood overhemd.";
  const ceilingUsd = 0.2;
  const contentHash = productionContentHash({
    message,
    characterName: "Milan",
    style: "photoreal-person",
    projectId: "zaken",
    ceilingUsd,
  });
  const approval: ProductionApproval = {
    id: "a1",
    customerId: "klant",
    projectId: "zaken",
    versionId: "v1",
    parts: ["image"],
    referenceIds: ["foto"],
    contentHash,
    ceilingUsd,
    expiresAt: "2026-12-19T00:00:00.000Z",
    consumedAt: null,
    orderKey: null,
  };
  const base = {
    message,
    characterName: "Milan",
    style: "photoreal-person" as const,
    approvals: [approval],
    now: "2026-12-18T12:00:00.000Z",
    customerId: "klant",
    projectId: "zaken",
    versionId: "v1",
    referenceIds: ["foto"],
    ceilingUsd,
    localOwner: true,
    adapter: "simulated" as const,
  };
  const simulated = fulfillDynamicOrder(base);
  assert.equal(simulated.status, 200);
  assert.equal(simulated.body.code, "SIMULATED");
  assert.equal(simulated.body.sent, false);
  assert.equal(simulated.body.providerCalls, 0);
  const prompt = (simulated.body.payload as { prompt: string }).prompt;
  assert.match(prompt, /rood overhemd|shirt/);
  assert.match(prompt, /photoreal/);
  assert.equal(/DESIGNER|CHEFF|Rasta|Sergio/.test(prompt), false);
  const live = fulfillDynamicOrder({ ...base, adapter: "live" });
  assert.equal(live.status, 409);
  assert.equal(live.body.ok, false);
  assert.equal(live.body.code, "NOT_SENT");
  assert.equal(live.body.sent, false);
  assert.equal(live.body.providerCalls, 0);
  const changed = fulfillDynamicOrder({ ...base, message: "Laat haar vandaag een zwarte jurk dragen.", characterName: "Noor" });
  assert.equal(changed.status, 403);
  const stranger = fulfillDynamicOrder({ ...base, localOwner: false });
  assert.equal(stranger.body.code, "UNPRICED_PROVIDER_BLOCKED");
});

test("the recommended follow-up stays in the local planner", () => {
  const message = "Doe de aanbevolen versie. Houd het lekker vlot, gebruik dezelfde personages en laat de geluiden en gesprekken natuurlijk in elkaar overlopen.";
  const turn = planCustomerTurn({ message });
  assert.equal(interpretationRoute(message, turn), "local");
  assert.equal(turn.patches.some((patch) => patch.value === "aanbevolen"), true);
  assert.equal(turn.patches.some((patch) => patch.value === "overlappend"), true);
});
