/**
 * Customer HC estimate for the prepared introduction catalog.
 * A preset price replaces the bundled actions. Reuse is 0 HC.
 * This module never reserves or spends HC.
 */

import {
  introPresetHc,
  STUDIO_INTRO_HC_CATALOG,
} from "@/lib/studio-intro-pricing-catalog";

export type IntroQuoteLine = {
  id: string;
  action: string;
  hc: number;
  reused: boolean;
};

export type IntroProductionQuoteInput = {
  presetId?: string | null;
  images?: number;
  reusedImages?: number;
  motionBlocks5s1080?: number;
  reusedMotionBlocks?: number;
  lipsyncBlocks5s?: number;
  reusedLipsyncBlocks?: number;
  voices?: number;
  reusedVoices?: number;
  talkingAvatar?: boolean;
  music?: boolean;
  sfx?: number;
  montage?: boolean;
  languageVersion?: boolean;
  repairs?: {
    images?: number;
    motionBlocks5s1080?: number;
    lipsyncBlocks5s?: number;
  };
};

export type IntroProductionQuote = {
  lines: IntroQuoteLine[];
  totalHc: number;
  presetApplied: boolean;
  bundledActionsExcluded: boolean;
  reservedHc: 0;
  consumedHc: 0;
};

function startedBlocks(count: number | undefined): number {
  if (!count || count <= 0) return 0;
  return Math.floor(count);
}

export function quoteIntroProduction(input: IntroProductionQuoteInput): IntroProductionQuote {
  const lines: IntroQuoteLine[] = [];
  const presetHc = input.presetId ? introPresetHc(input.presetId) : null;
  const presetApplied = presetHc != null && presetHc > 0;

  if (presetApplied && input.presetId) {
    lines.push({
      id: `preset:${input.presetId}`,
      action: "preset_bundle",
      hc: presetHc,
      reused: false,
    });
  } else if (input.talkingAvatar) {
    lines.push({
      id: "talking-avatar",
      action: "lipsync_talking_avatar",
      hc: STUDIO_INTRO_HC_CATALOG.lipsync_talking_avatar,
      reused: false,
    });
  } else {
    const newImages = Math.max(0, startedBlocks(input.images) - startedBlocks(input.reusedImages));
    if (newImages > 0) {
      lines.push({
        id: "images",
        action: "image_generation",
        hc: newImages * STUDIO_INTRO_HC_CATALOG.image_generation,
        reused: false,
      });
    }
    if (startedBlocks(input.reusedImages) > 0) {
      lines.push({ id: "images-reuse", action: "image_reuse", hc: 0, reused: true });
    }

    const newMotion = Math.max(0, startedBlocks(input.motionBlocks5s1080) - startedBlocks(input.reusedMotionBlocks));
    if (newMotion > 0) {
      lines.push({
        id: "motion",
        action: "motion_render_5s_1080p_turbo",
        hc: newMotion * STUDIO_INTRO_HC_CATALOG.motion_render_5s_1080p_turbo,
        reused: false,
      });
    }
    if (startedBlocks(input.reusedMotionBlocks) > 0) {
      lines.push({ id: "motion-reuse", action: "motion_reuse", hc: 0, reused: true });
    }
    const newLips = Math.max(0, startedBlocks(input.lipsyncBlocks5s) - startedBlocks(input.reusedLipsyncBlocks));
    if (newLips > 0) {
      lines.push({
        id: "lipsync",
        action: "lipsync_5s",
        hc: newLips * STUDIO_INTRO_HC_CATALOG.lipsync_5s,
        reused: false,
      });
    }
    if (startedBlocks(input.reusedLipsyncBlocks) > 0) {
      lines.push({ id: "lipsync-reuse", action: "lipsync_reuse", hc: 0, reused: true });
    }
    const newVoices = Math.max(0, startedBlocks(input.voices) - startedBlocks(input.reusedVoices));
    if (newVoices > 0) {
      lines.push({
        id: "voice",
        action: "voice_generation",
        hc: newVoices * STUDIO_INTRO_HC_CATALOG.voice_generation,
        reused: false,
      });
    }
    if (startedBlocks(input.reusedVoices) > 0) {
      lines.push({ id: "voice-reuse", action: "voice_reuse", hc: 0, reused: true });
    }
  }

  if (input.music) {
    lines.push({
      id: "music",
      action: "music_generation",
      hc: STUDIO_INTRO_HC_CATALOG.music_generation,
      reused: false,
    });
  }
  if (startedBlocks(input.sfx) > 0) {
    lines.push({
      id: "sfx",
      action: "sfx_generation",
      hc: startedBlocks(input.sfx) * STUDIO_INTRO_HC_CATALOG.sfx_generation,
      reused: false,
    });
  }
  if (input.montage) {
    lines.push({ id: "montage", action: "montage_local", hc: 0, reused: false });
  }
  if (input.languageVersion) {
    lines.push({ id: "language", action: "language_version_local", hc: 0, reused: false });
  }

  const repairImages = startedBlocks(input.repairs?.images);
  const repairMotion = startedBlocks(input.repairs?.motionBlocks5s1080);
  const repairLips = startedBlocks(input.repairs?.lipsyncBlocks5s);
  if (repairImages > 0) {
    lines.push({
      id: "repair-images",
      action: "scene_repair_image",
      hc: repairImages * STUDIO_INTRO_HC_CATALOG.scene_repair_image,
      reused: false,
    });
  }
  if (repairMotion > 0) {
    lines.push({
      id: "repair-motion",
      action: "scene_repair_motion_5s_1080p",
      hc: repairMotion * STUDIO_INTRO_HC_CATALOG.scene_repair_motion_5s_1080p,
      reused: false,
    });
  }
  if (repairLips > 0) {
    lines.push({
      id: "repair-lipsync",
      action: "lipsync_repair_5s",
      hc: repairLips * STUDIO_INTRO_HC_CATALOG.lipsync_repair_5s,
      reused: false,
    });
  }

  return {
    lines,
    totalHc: lines.reduce((sum, line) => sum + line.hc, 0),
    presetApplied,
    bundledActionsExcluded: presetApplied,
    reservedHc: 0,
    consumedHc: 0,
  };
}

export function customerFacingHcTotal(quote: IntroProductionQuote): string {
  return `${quote.totalHc} HC`;
}

/** Internal nominal face. Customer checkout still uses pack or plan cash, not this figure. */
export function nominalHcFaceEur(totalHc: number): number {
  return Math.round(Math.max(0, totalHc)) / 100;
}
