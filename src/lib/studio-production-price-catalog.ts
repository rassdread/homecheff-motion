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
  "motion_render_5s_1080p_turbo",
  "lipsync_5s",
  "image_edit",
] as const;

export function activeIntroPricing(env: NodeJS.ProcessEnv = process.env): boolean {
  return introPricingIsActive(env);
}

export function activeActionHc(action: string, env: NodeJS.ProcessEnv = process.env): number | null {
  if (introPricingIsActive(env)) {
    const intro = (STUDIO_INTRO_HC_CATALOG as Record<string, number>)[action];
    if (typeof intro === "number") return intro;
  }
  const live = (STUDIO_NL_HC_ACTION_TARGETS as Record<string, number>)[action];
  return typeof live === "number" ? live : null;
}

export function activePresetHc(presetId: string, env: NodeJS.ProcessEnv = process.env): number | null {
  if (presetId === "business-series-guest") return null;
  if (!introPricingIsActive(env)) return null;
  const hc = introPresetHc(presetId);
  if (hc == null || hc <= 0) return null;
  return hc;
}

export function liveCatalogStillActive(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    !introPricingIsActive(env) &&
    activeActionHc("image_generation", env) === 12 &&
    activeActionHc("motion_render_5s_720p_turbo", env) === 80 &&
    activeActionHc("lipsync_talking_avatar", env) === 100 &&
    activeActionHc("motion_render_5s_1080p_turbo", env) == null
  );
}
