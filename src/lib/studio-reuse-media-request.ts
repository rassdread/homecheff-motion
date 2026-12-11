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

export const REUSE_DEFAULT_MUSIC_VOLUME = 0.34;
export const REUSE_DEFAULT_END_CARD_SECONDS = 2;
const SLIDE_SECONDS = 3;

/** Only the fields the follow-up actually asks to change. */
export type ReuseMediaAdjustment = {
  musicVolume?: number;
  endCardSeconds?: number;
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

function mentionsDucking(value: string): boolean {
  return (
    value.includes("tijdens het spreken") ||
    value.includes("tijdens spreken") ||
    value.includes("tijdens spraak") ||
    value.includes("during speech") ||
    value.includes("while speaking") ||
    value.includes("during the voice")
  );
}

/** Drop a "softer during speech" phrase so it is not also read as a bed-volume change. */
function withoutDuckingClause(value: string): string {
  return value.replace(
    /(?:muziek|music)\s+(?:zachter|softer|quieter)\s+(?:tijdens (?:het )?spreken|tijdens spraak|during speech|while speaking|during the voice)/g,
    " "
  );
}

function asksSofterMusic(value: string): boolean {
  const bed = withoutDuckingClause(value);
  return (
    bed.includes("muziek zachter") ||
    bed.includes("music quieter") ||
    bed.includes("music softer") ||
    (bed.includes("zachter") && bed.includes("muziek")) ||
    (bed.includes("quieter") && bed.includes("music")) ||
    (bed.includes("softer") && bed.includes("music"))
  );
}

function endCardExtraSeconds(value: string): number | null {
  if (!value.includes("eindkaart") && !value.includes("end card")) return null;
  const numbered = value.match(/(\d+)\s*(?:seconde|second)/);
  const asksLonger =
    Boolean(numbered) ||
    value.includes("langer") ||
    value.includes("longer") ||
    value.includes("één seconde") ||
    value.includes("een seconde") ||
    value.includes("one second");
  if (!asksLonger) return null;
  if (numbered) return Number(numbered[1]);
  return 1;
}

export function readReuseMediaAdjustment(
  text: string,
  current?: { musicVolume?: number; endCardSeconds?: number } | null
): ReuseMediaAdjustment {
  const value = text.toLowerCase();
  const change: ReuseMediaAdjustment = {};
  if (asksSofterMusic(value)) {
    const base = current?.musicVolume ?? REUSE_DEFAULT_MUSIC_VOLUME;
    change.musicVolume = Math.max(0.04, Math.round(base * 0.5 * 100) / 100);
  }
  const extra = endCardExtraSeconds(value);
  if (extra !== null && Number.isFinite(extra)) {
    const base = current?.endCardSeconds ?? REUSE_DEFAULT_END_CARD_SECONDS;
    change.endCardSeconds = base + extra;
  }
  return change;
}

export function applyReuseFieldChanges<T extends { musicVolume: number; endCardSeconds: number }>(
  settings: T,
  change: ReuseMediaAdjustment
): T {
  return {
    ...settings,
    ...(change.musicVolume !== undefined ? { musicVolume: change.musicVolume } : {}),
    ...(change.endCardSeconds !== undefined ? { endCardSeconds: change.endCardSeconds } : {}),
  };
}

/** A follow-up on an existing reuse project: volume, end-card duration, or ducking. */
export function isReuseFollowUp(text: string): boolean {
  const change = readReuseMediaAdjustment(text);
  return change.musicVolume !== undefined || change.endCardSeconds !== undefined || mentionsDucking(text.toLowerCase());
}

/**
 * Subtitles use text the customer supplied or a transcript already stored on the project.
 * No speech-to-text provider is called. A paid transcript belongs on the existing cost preview.
 */
export function resolveReuseSubtitleText(input: {
  prompt: string;
  suppliedText?: string | null;
}): { text: string | null; source: "stored_text" | "none" } {
  const supplied = input.suppliedText?.trim() || reuseSubtitleText(input.prompt);
  if (supplied) return { text: supplied, source: "stored_text" };
  if (reuseRequestsSubtitles(input.prompt)) {
    throw new Error("SUBTITLES_NEED_TEXT");
  }
  return { text: null, source: "none" };
}

export function reuseRouteError(code: string): { ok: false; code: string; error?: string } {
  if (code === "SUBTITLES_NEED_TEXT") {
    return {
      ok: false,
      code,
      error: "Subtitles still need text or an existing transcript. No transcription was started.",
    };
  }
  return { ok: false, code };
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
