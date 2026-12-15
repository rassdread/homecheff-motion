import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planCustomerProduction } from "@/lib/studio-2-customer-plan";
import { quoteCreativeCustomerProduction } from "@/server/studio/creative-customer-production";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

describe("customer production plan", () => {
  it("quotes the same red-carpet preparation as the existing catalog", () => {
    const plan = planCustomerProduction({
      presetId: "red_carpet_moment",
      hasPortrait: true,
      characterCount: 1,
      characterIds: ["character-a"],
    });
    const quote = quoteCreativeCustomerProduction({ presetId: "red_carpet_moment", hasPortrait: true });
    assert.equal(plan.method, "prepare_then_img2video");
    assert.equal(plan.approvalRequired, true);
    assert.equal(plan.totalHc, quote.totalHc);
    assert.equal(plan.totalHc, STUDIO_NL_HC_ACTION_TARGETS.image_generation + STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo);
    assert.equal(plan.trace.find((row) => row.role === "primary_portrait")?.destination, "image_preparation");
    assert.equal(plan.trace.find((row) => row.role === "motion_plate")?.destination, "motion_image");
  });

  it("keeps a second character and a place on the preparation, not as an end frame", () => {
    const plan = planCustomerProduction({
      presetId: "score_goal",
      characterCount: 2,
      hasEnvironment: true,
      hasProduct: true,
      characterIds: ["rasta", "cheff"],
      environmentId: "garden",
      productId: "ball",
    });
    assert.equal(plan.method, "prepare_then_img2video");
    assert.equal(plan.trace.find((row) => row.role === "additional_character")?.destination, "image_preparation");
    assert.equal(plan.trace.find((row) => row.role === "location")?.destination, "image_preparation");
    assert.equal(plan.trace.find((row) => row.role === "product")?.destination, "image_preparation");
    assert.equal(plan.trace.some((row) => row.destination === "motion_image" && row.role === "location"), false);
  });

  it("skips preparation when an approved scene is reused and skips motion for a volume edit", () => {
    const reused = planCustomerProduction({
      presetId: "red_carpet_moment",
      characterCount: 1,
      reuseApprovedScene: true,
    });
    assert.equal(reused.approvalRequired, false);
    assert.equal(reused.operations.some((row) => row.action === "image"), false);
    assert.equal(reused.operations.some((row) => row.action === "motion"), true);
    assert.equal(reused.totalHc, STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo);
    const volume = planCustomerProduction({
      presetId: "red_carpet_moment",
      hasPortrait: true,
      change: "volume",
    });
    assert.equal(volume.method, "edit_only");
    assert.equal(volume.totalHc, 0);
  });
});
