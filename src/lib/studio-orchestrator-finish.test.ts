import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildScenePrompt } from "@/lib/studio-prompt-builder";
import { compositionSafeFrameNote } from "@/lib/studio-composition-recovery";
import {
  assessProductionWorkerOverlay,
  RENDER_CONTRACT_WORKER_COMMITS,
  planPricedCompositionRecovery,
  selectOrchestratorSceneTexts,
} from "@/server/studio/studio-orchestrator-finish";
import { getActionCost } from "@/server/studio-account/studio-action-cost-registry";
import { resolveTextPlacementTwoPass } from "@/server/animation-export/text-placement-reservation";
import type { TextAvoidZone } from "@/types/text-avoid-zone";

function face(x: number): TextAvoidZone {
  return {
    type: "face",
    x,
    y: 0.18,
    width: 0.18,
    height: 0.1,
    confidence: 1,
    source: "mediapipe",
    weight: 1,
  };
}

describe("orchestrator composition and text handoff", () => {
  it("does not park text on the side bodies when faces span the frame", () => {
    const placed = resolveTextPlacementTwoPass({
      layerId: "headline",
      x: 70,
      y: 588,
      fontSize: 42,
      alignment: 1,
      lines: ["Ontdek lokaal talent"],
      frameW: 784,
      frameH: 1176,
      zones: [face(0.05), face(0.4), face(0.72)],
      placedReservations: [],
    });
    assert.notEqual(placed.alignment, 1);
    assert.notEqual(placed.alignment, 3);
    assert.ok(placed.x > 200 && placed.x < 584, `x=${placed.x}`);
  });

  it("tells image generation to keep subjects inside the 9:16 window", () => {
    const note = compositionSafeFrameNote({
      aspect: "9:16",
      stillWidth: 1024,
      stillHeight: 1536,
    });
    assert.match(note, /864×1536/);
    assert.match(note, /1024×1536/);
    const scene = {
      sceneId: "scene-1",
      order: 0,
      title: "Vertrek",
      description: "",
      location: null,
      characters: [],
      props: [],
      action: "",
      emotion: "",
      camera: "",
      transitionToNext: "",
      durationSeconds: 6,
      shotType: "wide",
      cameraMovement: "static",
      sceneEnergy: "calm",
    };
    const prompt = buildScenePrompt(scene, undefined, undefined, {
      exportAspectRatio: "9:16",
    });
    assert.match(prompt.prompt, /864×1536/);
  });

  it("plans a paid image edit only after free crops are unavailable", () => {
    const steps = planPricedCompositionRecovery({
      requestedAspect: "9:16",
      stillWidth: 1024,
      stillHeight: 1536,
      safeCrop: false,
      identityMatchesPlan: false,
    });
    assert.equal(steps.find((step) => step.action === "centered_crop")?.available, false);
    assert.equal(steps.find((step) => step.action === "shifted_crop")?.available, false);
    assert.equal(steps.find((step) => step.action === "reframe")?.available, false);
    const edit = steps.find((step) => step.action === "image_edit");
    assert.equal(edit?.paid, true);
    assert.equal(edit?.credits, getActionCost("image_edit")?.defaultCreditCost);
    assert.ok((edit?.credits ?? 0) > 0);
    assert.equal(edit?.available, true);
    const regenerate = steps.find((step) => step.action === "regenerate");
    assert.equal(regenerate?.credits, getActionCost("image_generation")?.defaultCreditCost);
  });

  it("keeps spoken viewer lines and drops internal production instructions", () => {
    const texts = selectOrchestratorSceneTexts({
      scenes: [
        {
          sceneId: "scene-1",
          order: 0,
          title: "Ontdek lokaal talent",
          description: "Maak een verticale 9:16 filmische promotievideo",
          action: "Action: walk",
          emotion: "",
        },
      ],
      narrationScript: "Ontdek lokaal talent, hier in Rotterdam.",
      brandName: "HomeCheff",
    });
    assert.equal(texts[0]?.heroText, "Ontdek lokaal talent");
    assert.equal(texts[0]?.subtitle, "");
    assert.equal(texts[0]?.finaleFooter, "HomeCheff");
    assert.equal(JSON.stringify(texts).includes("hier in Rotterdam"), false);
  });

  it("does not promote an internal scene title or a bracket label", () => {
    const texts = selectOrchestratorSceneTexts({
      scenes: [
        {
          sceneId: "scene-1",
          order: 0,
          title: "Eerste ontmoeting",
          description: "[HomeCheff - The Journey - CHEFF]",
          action: "",
          emotion: "",
        },
      ],
      narrationScript: "Ontdek lokaal talent, hier in Rotterdam.",
      brandName: "HomeCheff",
    });
    assert.equal(texts[0]?.heroText, "Ontdek lokaal talent");
    assert.equal(texts[0]?.subtitle, "");
    assert.equal(JSON.stringify(texts).includes("Eerste ontmoeting"), false);
    assert.equal(JSON.stringify(texts).includes("hier in Rotterdam"), false);
    assert.equal(JSON.stringify(texts).includes("[HomeCheff"), false);
  });

  it("refuses a text burn when the worker image lacks libass or is a different commit", () => {
    const stale = assessProductionWorkerOverlay({
      appCommit: "c67dc3809f7631ce8953693ec6788f31294f1c13",
      workerCommit: "7c2d36c74c447ad64e0d65565ae821e142204a45",
      hasSubtitles: null,
      hasAss: null,
      fontReadable: true,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.code, "WORKER_LIBASS_MISSING");

    const mismatch = assessProductionWorkerOverlay({
      appCommit: "abc",
      workerCommit: "def",
      hasSubtitles: true,
      hasAss: true,
      fontReadable: true,
    });
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) assert.equal(mismatch.code, "WORKER_IMAGE_STALE");

    const ready = assessProductionWorkerOverlay({
      appCommit: "abc",
      workerCommit: "abc",
      hasSubtitles: true,
      hasAss: true,
      fontReadable: true,
    });
    assert.equal(ready.ok, true);

    const compatible = assessProductionWorkerOverlay({
      appCommit: "studio-only-commit",
      workerCommit: RENDER_CONTRACT_WORKER_COMMITS[0],
      hasSubtitles: true,
      hasAss: true,
      fontReadable: true,
    });
    assert.equal(compatible.ok, true);
  });
});
