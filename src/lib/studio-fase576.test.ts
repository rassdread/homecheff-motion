import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { STUDIO_ACTION_TYPES } from "@/server/studio-account/studio-action-cost-registry";
import { scanCustomerPricingCoverage } from "./studio-customer-pricing-coverage";
import {
  capabilityHc,
  capabilityInventoryCounts,
  discoverDirectorCapabilities,
  getStudioCapability,
  listStudioCapabilities,
  matchStudioCapabilities,
  registerStudioCapability,
  capabilityForCustomerAction,
  registeredCustomerActions,
  resetRegisteredStudioCapabilitiesForTests,
  unregisteredStudioActionTypes,
} from "./studio-universal-capability-registry";
import { planUniversalDirectorTurn, assertRegisteredExecutableCapability } from "./studio-universal-director";
import {
  planSemanticVideoAnalysis,
  representativeSampleTimestamps,
  requestsSemanticVideoAnalysis,
  semanticAnalysisIsProven,
  semanticVideoAnalysisReply,
} from "./studio-semantic-video-analysis";
import { classifyChatDirectorIntent } from "./studio-chat-director";
import { STUDIO_COMMERCIAL_OWNER_APPROVAL } from "./studio-commercial-owner-approval";
import { isNewStudioSubscriptionCheckoutEnabled, isNewStudioYearlyCheckoutEnabled } from "./studio-subscription-checkout-guard";

const ROOT = process.cwd();

function withIntro<T>(fn: () => T): T {
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    return fn();
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
}

test("every studio action type is registered for the universal director", () => {
  assert.deepEqual(unregisteredStudioActionTypes(), []);
  for (const action of STUDIO_ACTION_TYPES) {
    assert.ok(getStudioCapability(action), action);
  }
});

test("registry prices come from the central catalog and never start paid work from chat", () => {
  withIntro(() => {
    const image = getStudioCapability("image_generation");
    const montage = getStudioCapability("montage_local");
    const ocr = getStudioCapability("ocr_scan");
    assert.equal(capabilityHc(image!), 8);
    assert.equal(capabilityHc(montage!), 0);
    assert.equal(capabilityHc(ocr!), 3);
    const plan = planUniversalDirectorTurn({ message: "Maak een afbeelding van het product." });
    assert.equal(plan.paidGenerationAllowed, false);
    assert.equal(plan.requiresApproval, true);
    assert.equal(plan.hc, 8);
    assert.match(plan.replyNl, /expliciete goedkeuring/);
  });
});

test("reachable priced customer actions stay inside the capability registry", () => {
  withIntro(() => {
    const coverage = scanCustomerPricingCoverage(ROOT);
    const registered = new Set(registeredCustomerActions());
    const missing = coverage.actions
      .filter((row) => row.classification !== "unavailable")
      .map((row) => row.action)
      .filter((action) => !registered.has(action) && !capabilityForCustomerAction(action));
    assert.deepEqual(missing, [], missing.join(", "));
    assert.equal(coverage.unpriced.length, 0);
  });
});

test("future capabilities are discovered without a chat UI change", () => {
  resetRegisteredStudioCapabilitiesForTests();
  registerStudioCapability({
    id: "fase576_discovery_probe",
    descriptionNl: "Testfunctie voor automatische ontdekking.",
    descriptionEn: "Discovery probe.",
    commands: ["voer de ontdekkingstest uit"],
    requiredInputs: [],
    supportedFileTypes: [],
    outputs: ["ack"],
    providers: ["local"],
    providerLimits: [],
    dependencies: [],
    subscriptionRights: ["creator", "pro", "studio"],
    priceAction: "montage_local",
    chatBudgetClass: "zero_hc",
    availability: "available",
    requiresApproval: false,
    reusable: true,
    expectedDuration: "seconden",
    qualityChecks: [],
    errorHandling: "Alleen geregistreerd uitvoeren.",
    executor: "capability executor",
    chatConnection: "full",
  });
  const discovered = discoverDirectorCapabilities().map((item) => item.id);
  assert.equal(discovered.includes("fase576_discovery_probe"), true);
  const matched = matchStudioCapabilities("Voer de ontdekkingstest uit");
  assert.equal(matched[0]?.id, "fase576_discovery_probe");
  const plan = planUniversalDirectorTurn({ message: "Voer de ontdekkingstest uit" });
  assert.equal(plan.capability?.id, "fase576_discovery_probe");
  assert.equal(plan.paidGenerationAllowed, false);
  const chatUi = readFileSync(join(ROOT, "src/app/studio/app/proposal/page.tsx"), "utf8");
  assert.doesNotMatch(chatUi, /fase576_discovery_probe/);
  resetRegisteredStudioCapabilitiesForTests();
});

test("unregistered capabilities cannot be executed", () => {
  assert.throws(() => assertRegisteredExecutableCapability("unknown_route_call"), /CAPABILITY_NOT_REGISTERED/);
});

test("semantic video analysis does not treat metadata as content analysis", () => {
  const stamps = representativeSampleTimestamps(20, [0, 7, 14]);
  assert.ok(stamps.length >= 3);
  assert.equal(semanticAnalysisIsProven({
    durationSeconds: 20,
    sampledTimestamps: [1],
    framesAnalyzed: 1,
    transcriptPresent: false,
    story: null,
    characters: [],
    objects: [],
    scenes: [],
    camera: null,
    style: null,
    actions: [],
    speech: null,
    audio: null,
    subtitles: null,
    brand: null,
    continuity: null,
  }), false);
  assert.match(semanticVideoAnalysisReply({
    durationSeconds: 20,
    sampledTimestamps: [1],
    framesAnalyzed: 1,
    transcriptPresent: false,
    story: null,
    characters: [],
    objects: [],
    scenes: [],
    camera: null,
    style: null,
    actions: [],
    speech: null,
    audio: null,
    subtitles: null,
    brand: null,
    continuity: null,
  }), /Metadata of enkele frames/);
  assert.equal(requestsSemanticVideoAnalysis("Analyseer inhoudelijk wat er in deze video gebeurt"), true);
  withIntro(() => {
    const plan = planSemanticVideoAnalysis({ hasOwnedVideo: true, confirmed: false });
    assert.equal(plan.paidStarted, false);
    assert.equal(plan.hc, 8);
    assert.match(plan.replyNl, /pas na jouw akkoord/);
  });
});

test("natural follow-up commands still stay on the existing chat director", () => {
  assert.equal(classifyChatDirectorIntent("Vervang alleen scène 3"), "scene_scope");
  assert.equal(classifyChatDirectorIntent("Maak de muziek zachter wanneer iemand praat"), "music_volume");
  assert.equal(classifyChatDirectorIntent("Gebruik dezelfde stem als in mijn vorige productie"), "reuse_voice");
  const counts = capabilityInventoryCounts();
  assert.ok(counts.total >= STUDIO_ACTION_TYPES.length);
  assert.ok(counts.full > 0);
  assert.equal(listStudioCapabilities().some((item) => item.id === "studio_live_production" && item.chatConnection === "full"), true);
});

test("monthly checkout stays open and yearly checkout stays paused", () => {
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.monthlyCheckout, true);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.yearlyCheckout, false);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.accountantConfirmationReceived, false);
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), true);
  assert.equal(isNewStudioYearlyCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), false);
});

test("chat, plan and capability routes reuse the universal director", () => {
  const interpretation = readFileSync(join(ROOT, "src/app/api/studio/customer-interpretation/route.ts"), "utf8");
  const plan = readFileSync(join(ROOT, "src/app/api/studio/customer-plan/route.ts"), "utf8");
  const capabilities = readFileSync(join(ROOT, "src/app/api/studio/capabilities/route.ts"), "utf8");
  const draft = readFileSync(join(ROOT, "src/app/api/studio/customer-chat-draft/route.ts"), "utf8");
  assert.match(interpretation, /planUniversalDirectorTurn/);
  assert.match(plan, /planUniversalDirectorTurn/);
  assert.match(capabilities, /executeRegisteredStudioCapability/);
  assert.match(draft, /planUniversalDirectorTurn/);
  assert.match(interpretation, /hcConsumed: 0/);
});
