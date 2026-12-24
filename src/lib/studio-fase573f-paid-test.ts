/**
 * Temporary 5.73F paid-test authorization.
 * Global paid flags stay off. Only the internal Steve account may run
 * the controlled trial, and only while the server flag and expiry are valid.
 * Public catalog prices stay unchanged. HC is not debited in this test mode.
 */

import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { quoteMotion1080p, quoteViduLipsync, technicalHcFromProviderUsd } from "@/lib/studio-2-customer-prices";
import { OPENAI_DALLE3_IMAGE_USD, OPENAI_VISION_BASE_USD } from "@/lib/studio-cost-estimates";
import { LIVE_PRODUCTION_MAXIMUM_USD } from "@/lib/studio-certification-573b";

export const FASE_573F_TEST_EMAIL = "steve@homecheff.eu";
export const FASE_573F_TEST_FLAG = "STUDIO_PAID_TEST_573F";
export const FASE_573F_TEST_EXPIRES = "STUDIO_PAID_TEST_573F_EXPIRES";
export const FASE_573F_MAXIMUM_USD = LIVE_PRODUCTION_MAXIMUM_USD;

const FASE_573F_PAID_KINDS = new Set(["plate", "speech", "vision", "motion", "lipsync"]);

export function fase573fPaidTestAllowed(
  email?: string | null,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): boolean {
  if (env[FASE_573F_TEST_FLAG] !== "1") return false;
  const expires = env[FASE_573F_TEST_EXPIRES]?.trim() ?? "";
  const expiresAt = Date.parse(expires);
  if (!expires || !Number.isFinite(expiresAt) || expiresAt <= now) return false;
  return (email ?? "").trim().toLowerCase() === FASE_573F_TEST_EMAIL;
}

export function fase573fPaidKindAllowed(kind: string): boolean {
  return FASE_573F_PAID_KINDS.has(kind);
}

export type Fase573fQuoteLine = {
  id: string;
  action: string;
  hc: number;
  source: "live_catalog" | "technical_unpriced";
};

export type Fase573fShieldedQuote = {
  publicCatalogPriced: false;
  chargeHc: false;
  totalHc: number;
  lines: Fase573fQuoteLine[];
  expectedProviderUsd: number;
  note: string;
};

export function fase573fShieldedQuote(shots: Array<{ seconds: number; lipsync: boolean; speech?: string | null }>): Fase573fShieldedQuote {
  const imageHc = activeActionHc("image_generation") ?? technicalHcFromProviderUsd(OPENAI_DALLE3_IMAGE_USD);
  const voiceHc = activeActionHc("voice_generation") ?? 8;
  const visionHc = activeActionHc("premium_vision_analysis") ?? technicalHcFromProviderUsd(OPENAI_VISION_BASE_USD);
  const lines: Fase573fQuoteLine[] = [];
  shots.forEach((shot, index) => {
    lines.push({ id: `plate-${index + 1}`, action: "image_generation", hc: imageHc, source: "live_catalog" });
    const motion = quoteMotion1080p(shot.seconds);
    lines.push({
      id: `motion-${index + 1}`,
      action: "motion_render_5s_1080p_turbo",
      hc: motion.technicalHc,
      source: "technical_unpriced",
    });
    if (shot.speech) {
      lines.push({ id: `voice-${index + 1}`, action: "voice_generation", hc: voiceHc, source: "live_catalog" });
    }
    if (shot.lipsync) {
      const lipsync = quoteViduLipsync(shot.seconds);
      lines.push({
        id: `lipsync-${index + 1}`,
        action: "lipsync_5s",
        hc: lipsync.technicalHc,
        source: "technical_unpriced",
      });
    }
    lines.push({ id: `vision-${index + 1}`, action: "premium_vision_analysis", hc: visionHc, source: "live_catalog" });
  });
  lines.push({ id: "montage", action: "montage_local", hc: 0, source: "live_catalog" });
  lines.push({ id: "music-reuse", action: "character_reuse", hc: 0, source: "live_catalog" });
  const expectedProviderUsd = shots.reduce((sum, shot) => {
    const motionUsd = quoteMotion1080p(shot.seconds).providerUsd;
    const lipsyncUsd = shot.lipsync ? quoteViduLipsync(shot.seconds).providerUsd : 0;
    return sum + OPENAI_DALLE3_IMAGE_USD + motionUsd + lipsyncUsd + OPENAI_VISION_BASE_USD;
  }, 0.01);
  return {
    publicCatalogPriced: false,
    chargeHc: false,
    totalHc: lines.reduce((sum, line) => sum + line.hc, 0),
    lines,
    expectedProviderUsd: Math.round(expectedProviderUsd * 1000) / 1000,
    note: "Afgeschermde testquote. Publieke catalogusprijzen blijven ongewijzigd. Deze proef schrijft geen HC af.",
  };
}
