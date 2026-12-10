import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { COST_ACTION } from "@/server/provider-cost/cost-event-types";
import { defaultProviderCostSpec } from "@/server/studio-account/studio-action-cost-mapping";

describe("character generation provider cost", () => {
  it("records one scene-image estimate on the credit gate, not a second meter", () => {
    const spec = defaultProviderCostSpec({
      actionType: "character_generation",
      userId: "steve",
      relatedJobId: "generation-1",
    });
    assert.ok(spec);
    assert.equal(spec.costActionType, COST_ACTION.OPENAI_SCENE_IMAGE);
    assert.equal(spec.unitCostUsd, 0.04);

    const service = readFileSync(
      new URL("./studio-asset-reference-service.ts", import.meta.url),
      "utf8"
    );
    assert.equal(service.includes("meterOpenAiSceneImage"), false);

    const route = readFileSync(
      new URL("../../app/api/studio/asset-references/generate/route.ts", import.meta.url),
      "utf8"
    );
    assert.equal(route.includes("withStudioCreditGate"), true);
    assert.equal(route.includes("buildCostEvent"), true);
    assert.equal(route.includes("singleProviderRequest"), true);
  });
});
