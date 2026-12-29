import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fusionWorkflowRenderCredits } from "./editor-fusion-workflow-credits";
import { hcForContribution, netEurPerHc } from "./image-edit-commercial";
import { quoteOrchestratorProductionHc } from "./studio-orchestrator-hc-quote";
import { activeActionHc } from "./studio-production-price-catalog";
import { STUDIO_INTRO_HC_CATALOG } from "./studio-intro-pricing-catalog";
import { studioActionToCentralHcAction } from "@/server/studio-account/studio-central-hc-spend-policy";
import { resolveFusionRenderCreditsRequired } from "@/server/editor/editor-fusion-render-billing";
import { studioTestMediaPath } from "./studio-test-media-root";

const ROOT = process.cwd();
const introOn = { STUDIO_INTRO_PRICING_V567C: "on" };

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

test("the six remaining actions have a central HC classification", () => {
  withIntro(() => {
    assert.equal(activeActionHc("ai_analysis"), 8);
    assert.equal(activeActionHc("fusion_render"), 8);
    assert.equal(activeActionHc("studio_orchestrator_production"), 0);
    assert.equal(activeActionHc("subtitle_transcription"), 4);
    assert.equal(activeActionHc("translation_export"), 9);
    assert.equal(activeActionHc("transformation_session"), 6);
    assert.equal(activeActionHc("assistant_interpret"), 0);
    assert.equal(activeActionHc("ocr_scan"), 3);
    assert.equal(activeActionHc("publish_mp4_export"), 0);
    assert.equal(activeActionHc("montage_local"), 0);
    assert.equal(activeActionHc("language_version_local"), 0);
    assert.equal(studioActionToCentralHcAction("ai_analysis"), "ai_analysis");
    assert.equal(studioActionToCentralHcAction("fusion_render"), "fusion_render");
    assert.equal(fusionWorkflowRenderCredits("life_timeline"), 8);
    assert.equal(resolveFusionRenderCreditsRequired("character_fusion"), 8);
  });
  void introOn;
});

test("new paid rates stay at or above the contribution floor", () => {
  const net = netEurPerHc({
    packEur: 19.99,
    packHc: 1000,
    vatRate: 0.21,
    cardPercent: 0.015,
    cardFixedEur: 0.25,
  });
  assert.equal(
    STUDIO_INTRO_HC_CATALOG.subtitle_transcription,
    hcForContribution({ providerUsd: 0.02, usdToEur: 0.9366, netEurPerHc: net, contributionMargin: 0.65 }),
  );
  assert.equal(
    STUDIO_INTRO_HC_CATALOG.translation_export,
    hcForContribution({ providerUsd: 0.05, usdToEur: 0.9366, netEurPerHc: net, contributionMargin: 0.65 }),
  );
  assert.equal(
    STUDIO_INTRO_HC_CATALOG.transformation_session,
    hcForContribution({ providerUsd: 0.06, usdToEur: 0.9366, netEurPerHc: net, contributionMargin: 0.3 }),
  );
});

test("orchestrator quote sums already priced steps and adds no wrapper fee", () => {
  withIntro(() => {
    const quote = quoteOrchestratorProductionHc({
      intent: "brand_story",
      requiredAnalyses: [{ type: "image_analysis", labelKey: "learning", credits: 0, cached: false }],
      sceneCount: 4,
      estimatedVideoSeconds: 30,
    });
    assert.equal(quote, 8 + 4 * 8 + 6 * 82);
    const reused = quoteOrchestratorProductionHc({
      intent: "photo_story",
      requiredAnalyses: [{ type: "image_analysis", labelKey: "learning", credits: 0, cached: true }],
      sceneCount: 4,
      estimatedVideoSeconds: 30,
    });
    assert.equal(reused, 6 * 82);
    assert.equal(
      quoteOrchestratorProductionHc(
        {
          intent: "brand_story",
          requiredAnalyses: [],
          sceneCount: 4,
          estimatedVideoSeconds: 30,
        },
        0,
      ),
      0,
    );
  });
});

test("public catalog overlay drops leftover unpriced amounts", () => {
  const route = readFileSync(join(ROOT, "src/app/api/billing/pricing-catalog/route.ts"), "utf8");
  assert.match(route, /if \(hc == null\) return \[\]/);
  assert.doesNotMatch(route, /hc == null \? row/);
});

test("local language rerender and existing media fixtures stay available without a paid generation", () => {
  const languageRoute = readFileSync(
    join(ROOT, "src/app/api/instant-premium/projects/[id]/language-exports/route.ts"),
    "utf8",
  );
  assert.match(languageRoute, /actionType: "publish_mp4_export"/);
  assert.match(languageRoute, /alreadyTranslated \? "publish_mp4_export"/);

  const clip = studioTestMediaPath("public/fixtures/phase4f2a-clip.mp4");
  const tone = studioTestMediaPath("public/fixtures/phase4f2a-tone.wav");
  const scene = join(ROOT, "public/fixtures/phase4f2b4-scene.png");
  assert.ok(existsSync(clip) && existsSync(tone), "Original test video/audio not found; supply STUDIO_TEST_MEDIA_ROOT");
  assert.equal(existsSync(scene), true);
  assert.ok(statSync(clip).size > 0);
  assert.ok(statSync(tone).size > 0);
  assert.ok(statSync(scene).size > 0);
  assert.equal(readFileSync(scene).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
});
