/**
 * Customer HC quote for a confirmed live production.
 * Missing catalog prices stay unpriced. Reuse of an existing plate, voice or clip is 0 HC.
 */

import { activeActionHc } from "@/lib/studio-production-price-catalog";

export type LiveCustomerQuoteShot = {
  seconds: number;
  lipsync?: boolean;
  speech?: string | null;
  plateUrl?: string | null;
  speechUrl?: string | null;
  motionUrl?: string | null;
  lipsyncUrl?: string | null;
  motionMode?: "img2video" | "start_end";
  endPlateUrl?: string | null;
  speechTurns?: Array<{ speaker: string; speech: string }> | null;
  speechTurnUrls?: string[] | null;
  localPicture?: boolean;
  plateEdit?: boolean;
  plateReuseFrom?: string | null;
};

export type LiveCustomerQuoteLine = {
  id: string;
  action: string;
  hc: number;
  reused: boolean;
};

export type LiveCustomerQuote = {
  priced: boolean;
  totalHc: number;
  lines: LiveCustomerQuoteLine[];
};

export function liveQuoteWithinApprovedMax(quote: LiveCustomerQuote, approvedMaxHc: number): boolean {
  return quote.priced && Number.isSafeInteger(approvedMaxHc) && approvedMaxHc >= 0 && quote.totalHc <= approvedMaxHc;
}

function blocks5s(seconds: number): number {
  return Math.max(1, Math.ceil(Math.max(1, seconds) / 5));
}

function pricedHc(action: string, env?: NodeJS.ProcessEnv): number | null {
  return activeActionHc(action, env);
}

export function quoteLiveCustomerProduction(
  shots: LiveCustomerQuoteShot[],
  extras: { sfx?: number; music?: boolean } = {},
  env: NodeJS.ProcessEnv = process.env,
): LiveCustomerQuote {
  const lines: LiveCustomerQuoteLine[] = [];
  let priced = shots.length > 0;
  const imageHc = pricedHc("image_generation", env);
  const imageEditHc = pricedHc("image_edit", env);
  const voiceHc = pricedHc("voice_generation", env);
  const motionHc = pricedHc("motion_render_5s_1080p_turbo", env);
  const lipsyncHc = pricedHc("lipsync_5s", env);
  const visionHc = pricedHc("premium_vision_analysis", env);
  const sfxHc = pricedHc("sfx_generation", env);
  const musicHc = pricedHc("music_generation", env);

  shots.forEach((shot, index) => {
    const n = index + 1;
    if (shot.plateUrl || shot.plateReuseFrom) {
      lines.push({ id: `plate-${n}`, action: "image_reuse", hc: 0, reused: true });
    } else if (shot.plateEdit) {
      if (imageEditHc == null) priced = false;
      else lines.push({ id: `plate-${n}`, action: "image_edit", hc: imageEditHc, reused: false });
    } else if (imageHc == null) {
      priced = false;
    } else {
      lines.push({ id: `plate-${n}`, action: "image_generation", hc: imageHc, reused: false });
    }

    if (shot.motionMode === "start_end") {
      if (shot.endPlateUrl) {
        lines.push({ id: `end-plate-${n}`, action: "image_reuse", hc: 0, reused: true });
      } else if (imageHc == null) {
        priced = false;
      } else {
        lines.push({ id: `end-plate-${n}`, action: "image_generation", hc: imageHc, reused: false });
      }
    }

    const voiceCount = Math.max(shot.speechTurns?.length ?? 0, shot.speech ? 1 : 0);
    const reusedTurns = (shot.speechTurns?.length ?? 0) > 0 && (shot.speechTurnUrls?.length ?? 0) >= (shot.speechTurns?.length ?? 0);
    if (voiceCount > 0) {
      if (shot.speechUrl || reusedTurns) {
        lines.push({ id: `voice-${n}`, action: "voice_reuse", hc: 0, reused: true });
      } else if (voiceHc == null) {
        priced = false;
      } else {
        const remainingTurns = Math.max(0, voiceCount - (shot.speechTurnUrls?.length ?? 0));
        lines.push({ id: `voice-${n}`, action: "voice_generation", hc: voiceHc * remainingTurns, reused: remainingTurns === 0 });
      }
    }

    const motionBlocks = blocks5s(shot.seconds);
    if (shot.localPicture) {
      lines.push({ id: `motion-${n}`, action: "montage_local", hc: 0, reused: false });
    } else if (shot.motionUrl) {
      lines.push({ id: `motion-${n}`, action: "motion_reuse", hc: 0, reused: true });
    } else if (motionHc == null) {
      priced = false;
    } else {
      lines.push({ id: `motion-${n}`, action: "motion_render_5s_1080p_turbo", hc: motionBlocks * motionHc, reused: false });
    }

    if (shot.lipsync) {
      const lipsyncCount = Math.max(1, shot.speechTurns?.length ?? 1);
      if (shot.lipsyncUrl) {
        lines.push({ id: `lipsync-${n}`, action: "lipsync_reuse", hc: 0, reused: true });
      } else if (lipsyncHc == null) {
        priced = false;
      } else {
        lines.push({ id: `lipsync-${n}`, action: "lipsync_5s", hc: lipsyncCount * lipsyncHc, reused: false });
      }
    }

    if (shot.motionUrl || shot.localPicture) {
      lines.push({ id: `vision-${n}`, action: "vision_reuse", hc: 0, reused: true });
    } else if (visionHc == null) priced = false;
    else lines.push({ id: `vision-${n}`, action: "premium_vision_analysis", hc: visionHc, reused: false });
  });

  const sfxCount = Math.max(0, Math.floor(extras.sfx ?? 0));
  if (sfxCount > 0) {
    if (sfxHc == null) priced = false;
    else lines.push({ id: "sfx", action: "sfx_generation", hc: sfxCount * sfxHc, reused: false });
  }
  if (extras.music) {
    if (musicHc == null) priced = false;
    else lines.push({ id: "music", action: "music_generation", hc: musicHc, reused: false });
  }
  lines.push({ id: "montage", action: "montage_local", hc: 0, reused: false });

  return {
    priced,
    totalHc: priced ? lines.reduce((sum, line) => sum + line.hc, 0) : 0,
    lines,
  };
}
