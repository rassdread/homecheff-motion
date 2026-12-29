import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  capabilityInventoryCounts,
  getStudioCapability,
  listStudioCapabilities,
  matchStudioCapabilities,
  registerStudioCapability,
  resetRegisteredStudioCapabilitiesForTests,
} from "./studio-universal-capability-registry";
import { planUniversalDirectorTurn } from "./studio-universal-director";
import { planVoiceReuse, quoteSceneReplacement, requestsVoiceReuse } from "./studio-director-followup";
import { improveCustomerPrompt, suggestMusic, suggestVoices } from "./studio-director-suggestions";
import { classifyCustomerAction } from "./studio-customer-pricing-coverage";
import { classifyChatDirectorIntent } from "./studio-chat-director";
import { STUDIO_COMMERCIAL_OWNER_APPROVAL } from "./studio-commercial-owner-approval";
import { isNewStudioSubscriptionCheckoutEnabled, isNewStudioYearlyCheckoutEnabled } from "./studio-subscription-checkout-guard";
import { executeRegisteredStudioCapability } from "@/server/studio/studio-capability-executor";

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

test("scene replacement is quoted but remains partial until scoped execution exists", () => {
  const counts = capabilityInventoryCounts();
  assert.equal(counts.partial, 1);
  assert.equal(getStudioCapability("scene_replacement")?.chatConnection, "partial");
  assert.equal(counts.none, 0);
  assert.equal(counts.unavailable, 0);
  for (const id of [
    "fusion_render",
    "voice_clone",
    "transformation_session",
    "publish_photo_story",
    "publish_slideshow",
    "publish_voice_message",
    "publish_poster_export",
    "image_generation",
    "music_generation",
    "prompt_improvement",
    "voice_suggestion",
    "music_suggestion",
  ]) {
    assert.equal(getStudioCapability(id)?.chatConnection, "full", id);
    assert.equal(getStudioCapability(id)?.availability, "available", id);
  }
});

test("voice reuse keeps the existing voice id and does not quote a new voice when text stays the same", () => {
  withIntro(() => {
    assert.equal(requestsVoiceReuse("Gebruik dezelfde stem als in mijn vorige productie"), true);
    assert.equal(classifyChatDirectorIntent("Gebruik dezelfde stem als in mijn vorige productie"), "reuse_voice");
    assert.equal(matchStudioCapabilities("Gebruik dezelfde stem als in mijn vorige productie")[0]?.id, "character_reuse");
    const reused = planVoiceReuse({
      message: "Gebruik dezelfde stem als in mijn vorige productie",
      spokenTextChanged: false,
      existingAudioAvailable: true,
      rememberedVoiceId: "qbcUCuBjo1M1zPB7flaB",
    });
    assert.equal(reused.voiceId, "qbcUCuBjo1M1zPB7flaB");
    assert.equal(reused.reuseExistingAudio, true);
    assert.equal(reused.hc, 0);
    const plan = planUniversalDirectorTurn({ message: "Gebruik dezelfde stem als in mijn vorige productie", present: { audio: true, voiceId: "qbcUCuBjo1M1zPB7flaB" } });
    assert.equal(plan.hc, 0);
    assert.equal(plan.paidGenerationAllowed, false);
    const fresh = planVoiceReuse({
      message: "Gebruik dezelfde stem van CHEFF",
      spokenTextChanged: true,
      existingAudioAvailable: true,
    });
    assert.equal(fresh.voiceId, "qbcUCuBjo1M1zPB7flaB");
    assert.equal(fresh.regenerateVoice, true);
    assert.equal(fresh.hc, 8);
  });
});

test("scene replacement quotes every required part before approval", () => {
  withIntro(() => {
    const quote = quoteSceneReplacement("Vervang alleen scène 3");
    assert.equal(quote.needsImage, true);
    assert.equal(quote.needsMotion, true);
    assert.equal(quote.reuseOtherScenes, true);
    assert.equal(quote.hc, 90);
    assert.match(quote.replyNl, /90 HC/);
    assert.match(quote.replyNl, /opnieuw toestemming/);
    const plan = planUniversalDirectorTurn({ message: "Vervang alleen scène 3" });
    assert.equal(plan.capability?.id, "scene_replacement");
    assert.equal(plan.hc, 90);
    assert.equal(plan.paidGenerationAllowed, false);
    const audioOnly = quoteSceneReplacement("Vervang alleen scène 2, alleen de audio");
    assert.equal(audioOnly.needsImage, false);
    assert.equal(audioOnly.needsMotion, false);
    assert.equal(audioOnly.hc, 8);
  });
});

test("intelligent suggestions stay on the chat budget and do not start paid generation", () => {
  withIntro(() => {
    assert.equal(classifyCustomerAction("prompt_improvement").classification, "chat_budget");
    assert.equal(classifyCustomerAction("voice_suggestion").classification, "chat_budget");
    assert.equal(classifyCustomerAction("music_suggestion").classification, "chat_budget");
    const prompt = improveCustomerPrompt("CHEFF in de keuken");
    assert.match(prompt.improved, /CHEFF/);
    assert.match(prompt.replyNl, /0 HC/);
    const voices = suggestVoices("Welke stem past bij CHEFF?");
    assert.ok(voices.voices.some((voice) => voice.speaker === "cheff"));
    const music = suggestMusic("Stel vrolijke muziek voor", [{ id: "a", title: "Happy Home", category: "upbeat" }]);
    assert.equal(music.tracks[0]?.title, "Happy Home");
    const plan = planUniversalDirectorTurn({ message: "Verbeter deze prompt" });
    assert.equal(plan.capability?.id, "prompt_improvement");
    assert.equal(plan.paidGenerationAllowed, false);
  });
});

test("a newly registered capability can be discovered, planned, executed and return a result", async () => {
  resetRegisteredStudioCapabilitiesForTests();
  registerStudioCapability({
    id: "fase576b_execution_probe",
    descriptionNl: "Geïsoleerde uitvoerproef.",
    descriptionEn: "Isolated execution probe.",
    commands: ["voer de uitvoerproef uit"],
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
  const plan = planUniversalDirectorTurn({ message: "Voer de uitvoerproef uit" });
  assert.equal(plan.capability?.id, "fase576b_execution_probe");
  assert.equal(plan.paidGenerationAllowed, false);
  const executed = await executeRegisteredStudioCapability({
    ownerId: "probe-owner",
    capabilityId: "fase576b_execution_probe",
    confirmed: true,
    message: "Voer de uitvoerproef uit",
  });
  assert.equal(executed.ok, true);
  assert.deepEqual(executed.result, { ack: true });
  assert.equal(executed.hcConsumed, 0);
  const chatUi = readFileSync(join(ROOT, "src/app/studio/app/proposal/page.tsx"), "utf8");
  assert.doesNotMatch(chatUi, /fase576b_execution_probe/);
  resetRegisteredStudioCapabilitiesForTests();
});

test("chat pages execute capabilities in the same conversation", () => {
  const proposal = readFileSync(join(ROOT, "src/app/studio/app/proposal/page.tsx"), "utf8");
  const home = readFileSync(join(ROOT, "src/app/studio/app/page.tsx"), "utf8");
  const executor = readFileSync(join(ROOT, "src/server/studio/studio-capability-executor.ts"), "utf8");
  assert.match(proposal, /runChatCapabilityTurn/);
  assert.match(home, /runChatCapabilityTurn/);
  assert.match(proposal, /Keur deze stap goed/);
  assert.doesNotMatch(executor, /executeVia: "customer-production"/);
  assert.match(executor, /cloneCharacterVoice/);
  assert.match(executor, /consentConfirmed/);
  assert.deepEqual(listStudioCapabilities().filter((item) => item.chatConnection !== "full").map((item) => item.id), ["scene_replacement"]);
});

test("voice reuse planning reads existing customer audio before quoting a new voice", () => {
  const capabilities = readFileSync(join(ROOT, "src/app/api/studio/capabilities/route.ts"), "utf8");
  const draft = readFileSync(join(ROOT, "src/app/api/studio/customer-chat-draft/route.ts"), "utf8");
  const present = readFileSync(join(ROOT, "src/server/studio/director-plan-present.ts"), "utf8");
  assert.match(capabilities, /presentForDirectorPlan/);
  assert.match(draft, /presentForDirectorPlan/);
  assert.match(present, /memory.voices.length > 0/);
  withIntro(() => {
    const plan = planUniversalDirectorTurn({
      message: "Gebruik dezelfde stem als in mijn vorige productie",
      present: { audio: true },
    });
    assert.equal(plan.hc, 0);
    assert.equal(plan.requiresApproval, false);
  });
});

test("chat montage with music, sfx and ducking runs on the worker when the app has no ffmpeg", () => {
  const montage = readFileSync(join(ROOT, "src/server/studio/chat-media-montage.ts"), "utf8");
  const worker = readFileSync(join(ROOT, "worker/video-worker.ts"), "utf8");
  assert.match(montage, /requestWorkerChatMontage/);
  assert.match(montage, /localOnly/);
  assert.match(worker, /\/jobs\/chat-montage\/process/);
  assert.match(worker, /localOnly: true/);
});

test("monthly checkout stays open and yearly checkout stays paused", () => {
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.monthlyCheckout, true);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.yearlyCheckout, false);
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), true);
  assert.equal(isNewStudioYearlyCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), false);
});
