/**
 * One Studio production price source.
 * Live debit stays on the current catalog until intro pricing is activated.
 * Prepared intro rates remain available for quotes after owner approval.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import {
  introPresetHc,
  introPricingIsActive,
  STUDIO_INTRO_HC_CATALOG,
} from "@/lib/studio-intro-pricing-catalog";

export const LIVE_UNPRICED_ACTIONS = [
  "lipsync_5s",
] as const;

export function activeIntroPricing(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): boolean {
  return introPricingIsActive(env);
}

export function activeActionHc(action: string, env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): number | null {
  if (introPricingIsActive(env)) {
    const intro = (STUDIO_INTRO_HC_CATALOG as Record<string, number>)[action];
    if (typeof intro === "number") return intro;
  }
  const live = (STUDIO_NL_HC_ACTION_TARGETS as Record<string, number>)[action];
  return typeof live === "number" ? live : null;
}

export function activePresetHc(presetId: string, env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): number | null {
  if (presetId === "business-series-guest") return null;
  if (!introPricingIsActive(env)) return null;
  const hc = introPresetHc(presetId);
  if (hc == null || hc <= 0) return null;
  return hc;
}

/** Dedicated 8s 1080p rate for complete presets and single 6–8s clips. */
export function quoteEightSecond1080pHc(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): number | null {
  return activeActionHc("motion_render_8s_1080p_turbo", env);
}

export function quoteCompletePresetHc(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): number | null {
  return quoteEightSecond1080pHc(env);
}

/** HC for one motion project. 1080p clips of 6–8 seconds use the dedicated 8s rate. */
export function quoteMotionProjectHc(input: {
  resolution?: string | null;
  durationSeconds?: number | null;
  transitions?: number | null;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): number | null {
  const env = input.env ?? process.env;
  const hd = String(input.resolution ?? "").includes("1080");
  const seconds = Math.max(1, Number(input.durationSeconds) || 5);
  const transitions = Math.max(1, Math.floor(Number(input.transitions) || 1));
  if (hd && seconds > 5 && seconds <= 8) {
    const eight = quoteEightSecond1080pHc(env);
    return eight == null ? null : eight * transitions;
  }
  const unit = activeActionHc(hd ? "motion_render_5s_1080p_turbo" : "motion_render_5s_720p_turbo", env);
  if (unit == null) return null;
  const blocks = Math.max(1, Math.ceil(seconds / 5));
  return blocks * transitions * unit;
}

export function quoteLipsyncHc(
  durationSeconds?: number | null,
  kind: "talking_avatar" | "lipsync_5s" = "talking_avatar",
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): number | null {
  if (kind === "talking_avatar") {
    return activeActionHc("lipsync_talking_avatar", env);
  }
  const unit = activeActionHc("lipsync_5s", env);
  if (unit == null) return null;
  const seconds = Math.max(1, Number(durationSeconds) || 5);
  return Math.max(1, Math.ceil(seconds / 5)) * unit;
}

export function liveCatalogStillActive(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): boolean {
  return (
    !introPricingIsActive(env) &&
    activeActionHc("image_generation", env) === 12 &&
    activeActionHc("motion_render_5s_720p_turbo", env) === 80 &&
    activeActionHc("lipsync_talking_avatar", env) === 100 &&
    activeActionHc("motion_render_5s_1080p_turbo", env) === 82 &&
    activeActionHc("motion_render_8s_1080p_turbo", env) === 99
  );
}
