/**
 * Target NL B2C Studio catalog. Public checkout uses these consumer end prices.
 * €7.99/€24.99/€79.99 stay in OFFICIAL_SUBSCRIPTION_MONTHLY_EUR for existing Stripe subscriptions.
 */
import { OFFICIAL_SUBSCRIPTION_MONTHLY_EUR } from "@/lib/studio-subscription-prices";

export type StudioNlTargetPlanKey = "creator" | "pro" | "studio";

export type StudioNlTargetPlan = {
  planKey: StudioNlTargetPlanKey;
  grossConsumerPriceEur: number;
  monthlyHcGrant: number;
  vatCopyKey: "pricing.inclusiveVat";
  legacyPriceEur: number;
};

export const STUDIO_NL_TARGET_CATALOG: Record<StudioNlTargetPlanKey, StudioNlTargetPlan> = {
  creator: {
    planKey: "creator",
    grossConsumerPriceEur: 15,
    monthlyHcGrant: 900,
    vatCopyKey: "pricing.inclusiveVat",
    legacyPriceEur: OFFICIAL_SUBSCRIPTION_MONTHLY_EUR.creator,
  },
  pro: {
    planKey: "pro",
    grossConsumerPriceEur: 29,
    monthlyHcGrant: 1800,
    vatCopyKey: "pricing.inclusiveVat",
    legacyPriceEur: OFFICIAL_SUBSCRIPTION_MONTHLY_EUR.pro,
  },
  studio: {
    planKey: "studio",
    grossConsumerPriceEur: 79,
    monthlyHcGrant: 5000,
    vatCopyKey: "pricing.inclusiveVat",
    legacyPriceEur: OFFICIAL_SUBSCRIPTION_MONTHLY_EUR.studio,
  },
};

export const STUDIO_NL_HC_ACTION_TARGETS = {
  motion_render_5s_1080p_turbo: 82,
  motion_render_8s_1080p_turbo: 99,
  motion_render_5s_720p_turbo: 80,
  premium_vision_analysis: 8,
  /** Existing Growth catalog rows. Not new prices. image_edit stays in STUDIO_NL_HC_PENDING_ACTIONS. */
  voice_generation: 8,
  image_generation: 12,
  lipsync_talking_avatar: 100,
  music_generation: 22,
  sfx_generation: 11,
  voice_clone: 250,
} as const;

/** Prepared commercial action with no customer price. Absent from STUDIO_NL_HC_ACTION_TARGETS on purpose. */
export const STUDIO_NL_HC_PENDING_ACTIONS = {
  image_edit: { status: "pending" as const, hc: null },
};
