import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { interpretAssistantRequest } from "@/lib/assistant-interpretation-engine";
import {
  detectMotionActionPresetFromMessage,
  getAllMotionActionPresets,
  getMotionActionPreset,
  inspectPersonalizedVoiceRequest,
  isExplicitCameraOnlyRequest,
  resolveMotionPresetIntent,
} from "@/lib/motion-action-presets";
import {
  composePresetExecutionInstruction,
  evaluateMotionPresetPipeline,
  motionPresetCombinedPromptBlock,
} from "@/lib/motion-preset-engine-orchestrator";
import { mapMotionPresetToTransformationIntent } from "@/lib/studio-image-transformation-map";
import { selectMotionEngine } from "@/lib/studio-motion-route";
import { buildBudgetedViduPrompt } from "@/lib/vidu-prompt-budget";
import { buildViduStartEndRequestBody } from "@/lib/vidu-start-end-request";

const FIXTURE = "fixture://identity";
const PITCH = "fixture://pitch";

function requestFor(presetId: string, customerText = "") {
  const preset = getMotionActionPreset(presetId as never);
  assert.ok(preset);
  const snapshot = evaluateMotionPresetPipeline({
    presetId: preset.id,
    references: [{ id: "fixture-identity", role: "identity" }],
    imageCount: 1,
    instantMode: "transition",
    transitionSeconds: 5,
  });
  const block = [
    motionPresetCombinedPromptBlock(snapshot),
    customerText ? `Customer direction: ${customerText}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const budgeted = buildBudgetedViduPrompt({
    storyBlock: customerText || "Customer fixture.",
    motionBlock: block,
  });
  const body = buildViduStartEndRequestBody({
    model: "viduq2-turbo",
    startImageUrl: FIXTURE,
    endImageUrl: FIXTURE,
    prompt: budgeted.prompt,
    duration: preset.recommendedDurationSeconds,
    resolution: "720p",
  });
  return { preset, body, prompt: body.prompt };
}

describe("canonical preset execution propagation", () => {
  it("keeps every preset action and constraint in the offline start-end body", () => {
    const rows = getAllMotionActionPresets().map((preset) => {
      const { prompt } = requestFor(preset.id);
      return {
        id: preset.id,
        promptKept: prompt.includes(preset.promptTemplate.slice(0, 40)),
        negativeKept: prompt.includes(preset.negativePrompt.slice(0, 24)),
        generic: prompt.includes("Perform preset action beat"),
      };
    });
    assert.equal(rows.length, 67);
    assert.equal(rows.filter((row) => !row.promptKept).length, 0);
    assert.equal(rows.filter((row) => !row.negativeKept).length, 0);
    assert.equal(rows.filter((row) => row.generic).length, 0);
    const dance = requestFor("dance_challenge").prompt;
    const carpet = requestFor("red_carpet_moment").prompt;
    assert.notEqual(dance.slice(0, 80), carpet.slice(0, 80));
  });

  it("fails when the canonical action line is removed", () => {
    const preset = getMotionActionPreset("red_carpet_moment");
    assert.ok(preset);
    const { prompt } = requestFor(preset.id);
    assert.equal(prompt.includes(preset.promptTemplate.slice(0, 40)), true);
    const stripped = prompt.replace(`Canonical action: ${preset.promptTemplate}`, "");
    assert.equal(stripped.includes(preset.promptTemplate.slice(0, 40)), false);
  });

  it("scenario A keeps the red carpet action and a black suit", () => {
    const { prompt } = requestFor("red_carpet_moment", "Laat mij over de rode loper lopen in een zwart pak.");
    const preset = getMotionActionPreset("red_carpet_moment");
    assert.ok(prompt.includes(preset!.promptTemplate.slice(0, 40)));
    assert.match(prompt, /zwart pak/);
    assert.equal(prompt.includes("Perform preset action beat"), false);
    assert.equal(detectMotionActionPresetFromMessage("rode loper"), "red_carpet_moment");
  });

  it("scenario B keeps celebration distinct from scoring", () => {
    const intent = resolveMotionPresetIntent("Laat mij een doelpunt vieren in een groot stadion.");
    assert.equal(intent.status, "matched");
    if (intent.status === "matched") {
      assert.equal(intent.presetId, "goal_celebration");
    }
    const { prompt } = requestFor("goal_celebration", "in een groot stadion");
    assert.match(prompt, /stadion|stadium|Football stadium/i);
    assert.equal(prompt.includes("Perform preset action beat"), false);
  });

  it("scenario C does not celebrate when the customer wants to score", () => {
    for (const message of [
      "Laat mij zelf een doelpunt scoren.",
      "Laat mij een doelpunt maken.",
      "Laat mij de bal in de goal schieten.",
      "Ik wil zelf scoren.",
      "Ik schiet de bal in het doel.",
    ]) {
      const intent = resolveMotionPresetIntent(message);
      assert.equal(intent.status, "matched", message);
      if (intent.status === "matched") {
        assert.equal(intent.presetId, "score_goal");
      }
      assert.equal(detectMotionActionPresetFromMessage(message), "score_goal");
      const interpretation = interpretAssistantRequest(message, { locale: "nl" });
      assert.equal(interpretation?.inferredSettings.actionPresetId, "score_goal");
    }
  });

  it("scenario D keeps identity and pitch as different roles", () => {
    const intent = mapMotionPresetToTransformationIntent({
      presetId: "goal_celebration",
      slots: [
        { slotId: "person", role: "person", url: FIXTURE, required: true },
        { slotId: "background", role: "location", url: PITCH, required: false },
      ],
    });
    assert.equal(intent.baseAsset?.sourceSlotId, "person");
    assert.equal(intent.baseAsset?.role, "BASE");
    assert.ok(intent.references.some((row) => row.role === "LOCATION_REFERENCE"));
    assert.notEqual(intent.baseAsset?.sourceSlotId, "background");
    const route = selectMotionEngine({
      requestText: "Laat mij een doelpunt vieren",
      startImageUrl: FIXTURE,
      endImageUrl: PITCH,
      imageRoles: ["identity", "location"],
    });
    assert.equal(route.engine, "blocked_missing_assets");
    assert.ok(route.missing.includes("unsupported-reference-combination"));
    assert.equal(route.execute, false);
  });

  it("scenario E keeps a protected character with the action", () => {
    const { prompt } = requestFor("red_carpet_moment", "Gebruik mijn bestaande personage.");
    assert.match(prompt, /KEEP THE SAME FACE|preserve|Canonical action/i);
    assert.match(prompt, /bestaande personage/);
  });

  it("scenario F keeps dancing as body movement", () => {
    const { prompt, preset } = requestFor("dance_challenge");
    assert.match(prompt, new RegExp(preset.motionSettings.movement.slice(0, 18).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
    const route = selectMotionEngine({
      requestText: preset.motionSettings.movement,
      startImageUrl: FIXTURE,
    });
    assert.notEqual(route.kind, "camera");
  });

  it("scenario G keeps the action when camera and mood are added", () => {
    const text = composePresetExecutionInstruction({
      presetId: "red_carpet_moment",
      customerText: "Langzame camera. Maak de sfeer rustig.",
    });
    const preset = getMotionActionPreset("red_carpet_moment");
    assert.match(text, /Canonical action/);
    assert.ok(text.includes(preset!.promptTemplate.slice(0, 40)));
    assert.match(text, /Langzame camera/);
    assert.match(text, /rustig/);
  });

  it("scenario H records a name call without a voice request or a charge", () => {
    const heard = inspectPersonalizedVoiceRequest("Laat de fotografen Sergio roepen.");
    assert.equal(heard.requested, true);
    assert.equal(heard.providerCall, false);
    assert.equal(heard.additionalChargeApplied, false);
  });

  it("scenario I keeps free reuse off the motion route", () => {
    const route = selectMotionEngine({
      requestText: "Gebruik de bestaande beelden en maak alleen de muziek zachter.",
      existingMediaOnly: true,
    });
    assert.equal(route.engine, "reuse_edit");
    assert.equal(route.estimatedHc, 0);
    assert.equal(detectMotionActionPresetFromMessage("maak de muziek zachter"), null);
  });

  it("scenario J still allows an explicit camera zoom", () => {
    assert.equal(isExplicitCameraOnlyRequest("Ik wil een langzame camera zoom."), true);
    const route = selectMotionEngine({
      requestText: "slow camera zoom",
      startImageUrl: FIXTURE,
    });
    assert.equal(route.kind, "camera");
    assert.equal(route.execute, false);
  });

  it("keeps penalty and a combined score-then-celebrate request", () => {
    assert.equal(detectMotionActionPresetFromMessage("Laat mij een penalty nemen."), "penalty_kick");
    assert.equal(detectMotionActionPresetFromMessage("Laat mij een strafschop schieten."), "penalty_kick");
    const both = resolveMotionPresetIntent("Laat mij scoren en daarna mijn doelpunt vieren.");
    assert.equal(both.status, "sequence");
    if (both.status === "sequence") {
      assert.deepEqual(both.presetIds, ["score_goal", "goal_celebration"]);
    }
    assert.equal(detectMotionActionPresetFromMessage("Laat mij een vrije trap nemen."), "free_kick");
    const vague = resolveMotionPresetIntent("doelpunt");
    assert.equal(vague.status, "ambiguous");
  });

  it("does not call a provider while building the body", () => {
    const body = buildViduStartEndRequestBody({
      model: "viduq2-turbo",
      startImageUrl: FIXTURE,
      endImageUrl: FIXTURE,
      prompt: "Canonical action: fixture",
      duration: 5,
      resolution: "720p",
    });
    assert.equal(body.audio, false);
    assert.equal("negative_prompt" in body, false);
    assert.equal(body.images[0].startsWith("fixture://"), true);
  });
});
