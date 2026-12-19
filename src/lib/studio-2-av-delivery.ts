/**
 * Generic delivery checks for customer videos.
 * A matching duration is not lip-sync. A planned overlay is not a visible overlay.
 */

import { planPublishFinish, type FinishPlan, type FinishPlanInput } from "@/lib/studio-2-publish-finish";

export function planCustomerFinish(input: FinishPlanInput): FinishPlan {
  return planPublishFinish(input);
}

export type SpeechWindow = {
  id: string;
  speaker: string;
  start: number;
  end: number;
};

export function timelineDriftMs(videoSeconds: number, audioSeconds: number): number {
  return Math.round(Math.abs(videoSeconds - audioSeconds) * 1000);
}

export function speechFitsTimeline(lines: SpeechWindow[], duration: number): boolean {
  return lines.every((line) => line.start >= 0 && line.end > line.start && line.end <= duration + 0.05);
}

export function productPresentationSeconds(windows: Array<{ start: number; end: number }>): number {
  return Math.round(windows.reduce((sum, window) => sum + Math.max(0, window.end - window.start), 0) * 1000) / 1000;
}

export function exclusivePlayback(players: Array<{ pause: () => void }>, active: { pause: () => void }): void {
  for (const player of players) {
    if (player !== active) player.pause();
  }
}

export function avDurationsMatch(videoSeconds: number, audioSeconds: number, maxDriftMs = 80): boolean {
  return timelineDriftMs(videoSeconds, audioSeconds) <= maxDriftMs;
}

export function spokenLineNeedsLipsync(line: { speakerVisible: boolean; spoken: boolean }): boolean {
  return line.spoken && line.speakerVisible;
}

export function productWindowsFromShots(
  shots: Array<{ start: number; end: number; productHero: boolean }>,
): Array<{ start: number; end: number }> {
  return shots.filter((shot) => shot.productHero).map((shot) => ({ start: shot.start, end: shot.end }));
}

export function productionGoals(input: {
  wantsProducts: boolean;
  comedy: boolean;
  commercial: boolean;
}): { productSeconds: number; needsReactions: boolean; needsBrandClose: boolean } {
  return {
    productSeconds: input.wantsProducts ? 4 : 0,
    needsReactions: input.comedy,
    needsBrandClose: input.commercial,
  };
}

export function deliveryReady(input: {
  videoSeconds: number;
  audioSeconds: number;
  spokenLines: SpeechWindow[];
  productSeconds: number;
  comedy: boolean;
  commercial: boolean;
}): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!avDurationsMatch(input.videoSeconds, input.audioSeconds)) reasons.push("audio-video-drift");
  if (!speechFitsTimeline(input.spokenLines, input.videoSeconds)) reasons.push("speech-outside-timeline");
  if (input.productSeconds < 4) reasons.push("product-presentation-short");
  if (input.comedy && input.spokenLines.length < 1) reasons.push("comedy-without-dialogue");
  if (input.commercial && input.videoSeconds < 8) reasons.push("commercial-too-short");
  return { ok: reasons.length === 0, reasons };
}
