import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { quoteMotionProjectHc } from "@/lib/studio-production-price-catalog";
import { resolveAuthoritativeHcForAction } from "@/server/studio-account/hc-central-adapter";
import { getActionCost } from "@/server/studio-account/studio-action-cost-registry";

/** Legacy preset estimate (~60 SC for 5s@720p standard). */
export function legacyMotionRenderCreditsEstimate(estimatedCredits: number): number {
  return estimatedCredits;
}

/** When central HC ready, return the catalog HC for this resolution and duration. */
export function motionRenderAuthoritativeCredits(
  legacyEstimate: number,
  input?: { resolution?: string | null; durationSeconds?: number | null; transitions?: number | null },
): number {
  const quoted = quoteMotionProjectHc({
    resolution: input?.resolution,
    durationSeconds: input?.durationSeconds,
    transitions: input?.transitions,
  });
  if (quoted != null) return quoted;
  const hc = resolveAuthoritativeHcForAction("motion_render_5s_720p_turbo");
  if (hc != null) return hc;
  return legacyMotionRenderCreditsEstimate(legacyEstimate);
}

export const VIDEO_HC_TARGET = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;

/** Official list rate already used for the locked 5-second turbo row: $0.055/s × 5. */
export const MOTION_5S_PROVIDER_USD = 0.275;
export const MOTION_PRICED_UNIT_SECONDS = 5;

/**
 * A longer clip is a count of the existing 5-second unit.
 * Durations that are not a multiple of that unit stay unpriced.
 */
export function quoteMotionClip(durationSeconds: number):
  | { ok: true; units: number; hc: number; providerUsd: number }
  | { ok: false; code: "MOTION_DURATION_UNPRICED" } {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return { ok: false, code: "MOTION_DURATION_UNPRICED" };
  }
  if (durationSeconds % MOTION_PRICED_UNIT_SECONDS !== 0) {
    return { ok: false, code: "MOTION_DURATION_UNPRICED" };
  }
  const units = durationSeconds / MOTION_PRICED_UNIT_SECONDS;
  return {
    ok: true,
    units,
    hc: units * VIDEO_HC_TARGET,
    providerUsd: Math.round(units * MOTION_5S_PROVIDER_USD * 10000) / 10000,
  };
}

export type CentralQuoteLine = {
  action: string;
  quantity: number;
  hc: number | null;
  providerUsd: number | null;
  priced: boolean;
  blocksProvider: boolean;
};

const LOCAL_ZERO_ACTIONS = new Set([
  "montage",
  "local_render",
  "text_render",
  "subtitle_processing",
  "language_export_assembly",
]);

/**
 * Prices a production from the existing central rows.
 * A mapped action with no central row blocks that provider call and leaves the total open.
 * Local assembly is zero and is not charged again.
 */
export function quoteCentralProduction(input: {
  motionClipSeconds?: number[];
  catalogActions?: Array<{ action: keyof typeof STUDIO_NL_HC_ACTION_TARGETS; quantity: number }>;
  unpricedActions?: string[];
  localActions?: string[];
}): { lines: CentralQuoteLine[]; totalHc: number | null; totalProviderUsd: number | null; blockedActions: string[] } {
  const lines: CentralQuoteLine[] = [];
  for (const seconds of input.motionClipSeconds ?? []) {
    const clip = quoteMotionClip(seconds);
    lines.push(
      clip.ok
        ? {
            action: "motion_render_5s_720p_turbo",
            quantity: clip.units,
            hc: clip.hc,
            providerUsd: clip.providerUsd,
            priced: true,
            blocksProvider: false,
          }
        : {
            action: "motion_render_5s_720p_turbo",
            quantity: 0,
            hc: null,
            providerUsd: null,
            priced: false,
            blocksProvider: true,
          }
    );
  }
  for (const row of input.catalogActions ?? []) {
    const hcEach = STUDIO_NL_HC_ACTION_TARGETS[row.action];
    const usdEach = getActionCost(row.action)?.reservedCostUsd ?? null;
    const quantity = Math.max(0, Math.floor(row.quantity));
    lines.push({
      action: row.action,
      quantity,
      hc: hcEach * quantity,
      providerUsd: usdEach == null ? null : Math.round(usdEach * quantity * 10000) / 10000,
      priced: true,
      blocksProvider: false,
    });
  }
  for (const action of input.unpricedActions ?? []) {
    lines.push({
      action,
      quantity: 1,
      hc: null,
      providerUsd: getActionCost(action)?.reservedCostUsd ?? null,
      priced: false,
      blocksProvider: true,
    });
  }
  for (const action of input.localActions ?? []) {
    if (!LOCAL_ZERO_ACTIONS.has(action)) continue;
    lines.push({
      action,
      quantity: 1,
      hc: 0,
      providerUsd: 0,
      priced: true,
      blocksProvider: false,
    });
  }
  const blockedActions = lines.filter((line) => line.blocksProvider).map((line) => line.action);
  if (blockedActions.length > 0) {
    return { lines, totalHc: null, totalProviderUsd: null, blockedActions };
  }
  const totalHc = lines.reduce((sum, line) => sum + (line.hc ?? 0), 0);
  const totalProviderUsd = Math.round(lines.reduce((sum, line) => sum + (line.providerUsd ?? 0), 0) * 10000) / 10000;
  return { lines, totalHc, totalProviderUsd, blockedActions };
}
