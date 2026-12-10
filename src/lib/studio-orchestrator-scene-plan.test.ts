import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildStudioAnalysisPlan } from "@/lib/studio-analysis-planner";
import { resolveApprovedSceneCount } from "@/lib/studio-orchestrator-approved-plan";
import type { HcOrchestratorState } from "@/types/studio-video-production";

describe("orchestrator scene plan consistency", () => {
  it("uses the priced scene count instead of a hidden five-scene default", () => {
    const analysisPlan = buildStudioAnalysisPlan({
      intent: "product_commercial",
      characterId: "character-1",
      targetDurationSeconds: 30,
    });
    const orchestrator = {
      intent: "product_commercial",
      analysisPlan,
    } as HcOrchestratorState;

    assert.equal(analysisPlan.sceneCount, 4);
    assert.equal(analysisPlan.estimatedVideoSeconds, 30);
    assert.equal(resolveApprovedSceneCount(orchestrator), analysisPlan.sceneCount);
  });

  it("uses the same duration rule when the analysis plan is not attached yet", () => {
    const orchestrator = { intent: "product_commercial" } as HcOrchestratorState;
    assert.equal(resolveApprovedSceneCount(orchestrator), 4);
  });
});
