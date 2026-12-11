/**
 * Customer chat asks to assemble media the account already has.
 * This does not pick assets and does not call a provider.
 */

import {
  buildSharedTimelineRenderPlan,
  type SharedTimelineConsumption,
  type SharedTimelineCue,
  type SharedTimelineRenderPlan,
} from "@/lib/studio-shared-timeline-render";
import type { SubtitleTrackEntry } from "@/types/studio-voice-execution";

const DEFAULT_MUSIC_VOLUME = 0.34;
const SOFTER_MUSIC_VOLUME = 0.17;
const DEFAULT_END_CARD_SECONDS = 2;
const SLIDE_SECONDS = 3;

export type ReuseMediaAdjustment = {
  musicVolume: number;
  endCardSeconds: number;
};

export function requestsExistingMediaOnly(text: string): boolean {
  const value = text.toLowerCase();
  if (
    value.includes("genereer geen") ||
    value.includes("geen nieuwe") ||
    value.includes("do not generate") ||
    value.includes("don't generate") ||
    value.includes("dont generate") ||
    value.includes("no new ")
  ) {
    return true;
  }
  if (
    (value.includes("bestaande") || value.includes("existing")) &&
    (value.includes("beeld") ||
      value.includes("foto") ||
      value.includes("stem") ||
      value.includes("muziek") ||
      value.includes("voice") ||
      value.includes("music") ||
      value.includes("photo") ||
      value.includes("clip"))
  ) {
    return true;
  }
  return (
    value.includes("behoud") &&
    (value.includes("beeld") || value.includes("stem") || value.includes("voice") || value.includes("music"))
  );
}

export function readReuseMediaAdjustment(
  text: string,
  current?: Partial<ReuseMediaAdjustment> | null
): ReuseMediaAdjustment {
  const value = text.toLowerCase();
  const duckingOnly =
    value.includes("tijdens het spreken") ||
    value.includes("tijdens spreken") ||
    value.includes("tijdens spraak") ||
    value.includes("during speech") ||
    value.includes("while speaking") ||
    value.includes("during the voice");
  const softer =
    !duckingOnly &&
    (value.includes("muziek zachter") ||
      value.includes("music quieter") ||
      value.includes("softer") ||
      (value.includes("zachter") && value.includes("muziek")));
  const mentionsCard = value.includes("eindkaart") || value.includes("end card");
  const numbered = value.match(/(\d+)\s*(seconde|second)/);
  const oneWord = value.includes("één seconde") || value.includes("een seconde") || value.includes("one second");
  const extra = mentionsCard ? (numbered ? Number(numbered[1]) : oneWord || value.includes("langer") || value.includes("longer") ? 1 : 0) : 0;
  const baseVolume = current?.musicVolume ?? DEFAULT_MUSIC_VOLUME;
  const baseCard = current?.endCardSeconds ?? DEFAULT_END_CARD_SECONDS;
  return {
    musicVolume: softer ? Math.min(baseVolume, SOFTER_MUSIC_VOLUME) : baseVolume,
    endCardSeconds: baseCard + (Number.isFinite(extra) ? extra : 0),
  };
}

/** Blob path written by the existing orchestrator upload for this user. */
export function productionKeyOwnedBy(userId: string, storageKey: string): boolean {
  const owner = userId.trim();
  const key = storageKey.trim();
  if (!owner || !key || key.includes("..") || key.includes("\\") || key.startsWith("/")) {
    return false;
  }
  return key.startsWith(`production/${owner}/`);
}

function cue(
  kind: SharedTimelineCue["kind"],
  startSeconds: number,
  durationSeconds: number,
  label: string,
  assetUrl?: string | null
): SharedTimelineCue {
  return {
    kind,
    sceneId: null,
    characterId: null,
    startSeconds,
    durationSeconds,
    label,
    assetUrl: assetUrl ?? null,
  };
}

export function reuseRequestsSubtitles(text: string): boolean {
  const value = text.toLowerCase();
  return value.includes("ondertitel") || value.includes("subtitle");
}

export function buildReuseMediaTimeline(input: {
  imageCount: number;
  voiceUrl: string | null;
  musicUrl: string | null;
  subtitleText: string | null;
  subtitleEntries?: SubtitleTrackEntry[] | null;
  endCardText: string | null;
  musicVolume: number;
  endCardSeconds: number;
}): { timeline: SharedTimelineConsumption; plan: SharedTimelineRenderPlan } {
  const slides = Math.max(1, input.imageCount);
  const speechSeconds = slides * SLIDE_SECONDS;
  const endSeconds = Math.max(0.5, input.endCardSeconds);
  const durationSeconds = speechSeconds + endSeconds;
  const voice = input.voiceUrl?.trim() || null;
  const music = input.musicUrl?.trim() || null;
  const subtitle = input.subtitleText?.trim() || null;
  const endCard = input.endCardText?.trim() || null;
  const subtitleCues =
    input.subtitleEntries && input.subtitleEntries.length > 0
      ? input.subtitleEntries
          .filter((entry) => entry.text.trim())
          .map((entry) =>
            cue("subtitle", entry.start, Math.max(0.05, entry.end - entry.start), entry.text.trim())
          )
      : subtitle
        ? [cue("subtitle", 0, speechSeconds, subtitle)]
        : [];
  const timeline: SharedTimelineConsumption = {
    durationSeconds,
    video: [],
    dialogue: voice ? [cue("dialogue", 0, speechSeconds, subtitle || "voice", voice)] : [],
    narration: [],
    lipsync: [],
    music: music ? [cue("music", 0, durationSeconds, "existing-music", music)] : [],
    sfx: [],
    ambient: [],
    subtitle: subtitleCues,
    endCard: endCard ? [cue("end_card", speechSeconds, endSeconds, endCard)] : [],
    joins: [],
  };
  const plan = buildSharedTimelineRenderPlan(timeline);
  plan.musicVolume = input.musicVolume;
  return { timeline, plan };
}

export function reuseEndCardText(prompt: string): string | null {
  const value = prompt.toLowerCase();
  if (!value.includes("eindkaart") && !value.includes("end card")) return null;
  return "HomeCheff";
}

export function reuseSubtitleText(prompt: string): string | null {
  const match = prompt.match(/[«"“]([^"»”]{2,160})[»"”]/);
  return match?.[1]?.trim() || null;
}
