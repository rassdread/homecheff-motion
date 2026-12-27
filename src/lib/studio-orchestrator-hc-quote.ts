/**
 * Orchestrator productions bill the already priced underlying steps.
 * The orchestrator action itself adds no extra HC.
 */

import { activeActionHc } from "@/lib/studio-production-price-catalog";
import type { StudioAnalysisPlan, StudioVideoIntent } from "@/types/studio-video-production";

const LOCAL_PHOTO_INTENTS = new Set<StudioVideoIntent>(["slideshow", "photo_story", "travel_vlog"]);

export type OrchestratorHcQuoteInput = Pick<
  StudioAnalysisPlan,
  "intent" | "requiredAnalyses" | "sceneCount" | "estimatedVideoSeconds"
>;

export function quoteOrchestratorProductionHc(
  plan: OrchestratorHcQuoteInput,
  remainingScenes?: number,
): number {
  const scenesLeft = remainingScenes ?? plan.sceneCount;
  if (remainingScenes != null && remainingScenes <= 0) {
    return 0;
  }

  const analysisHc =
    remainingScenes == null && plan.requiredAnalyses.some((row) => !row.cached)
      ? (activeActionHc("premium_vision_analysis") ?? 0)
      : 0;
  const sceneUnit = activeActionHc("scene_generation") ?? activeActionHc("image_generation") ?? 0;
  const sceneHc = LOCAL_PHOTO_INTENTS.has(plan.intent) ? 0 : Math.max(0, scenesLeft) * sceneUnit;
  const motionUnit =
    activeActionHc("motion_render_5s_1080p_turbo") ??
    activeActionHc("motion_render_5s_720p_turbo") ??
    0;
  const blocks = Math.max(1, Math.ceil(Math.max(5, plan.estimatedVideoSeconds || 5) / 5));
  const motionHc = blocks * motionUnit;
  const publishHc = activeActionHc("publish_mp4_export") ?? 0;
  return analysisHc + sceneHc + motionHc + publishHc;
}

export function defaultOrchestratorPreviewHc(): number {
  return quoteOrchestratorProductionHc({
    intent: "brand_story",
    requiredAnalyses: [{ type: "image_analysis", labelKey: "learning", credits: 0, cached: false }],
    sceneCount: 4,
    estimatedVideoSeconds: 90,
  });
}
