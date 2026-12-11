/**
 * Decides which finished files become the picture and which become the soundtrack.
 * The shared-timeline mix does not insert a lipsync video into the picture.
 * This plan is the concat order. It does not call a provider.
 */

import type { GenerativeQuoteLine } from "@/lib/studio-generative-chat";
import { COMEDY_QUOTE_MAX_HC } from "@/lib/studio-generative-chat";

export { COMEDY_QUOTE_MAX_HC };

/** Opening garden, six speaking close-ups, basket last. */
export const COMEDY_PICTURE_ORDER = [
  { id: "nl-motion-garden-discovery", role: "motion", beat: "discovery" },
  { id: "nl-lipsync-rasta-discovery", role: "lipsync", beat: "discovery" },
  { id: "nl-lipsync-cheff-misunderstanding", role: "lipsync", beat: "misunderstanding" },
  { id: "nl-lipsync-rasta-grown", role: "lipsync", beat: "misunderstanding" },
  { id: "nl-lipsync-cheff-punchline", role: "lipsync", beat: "punchline" },
  { id: "nl-lipsync-cheff-reveal", role: "lipsync", beat: "reveal" },
  { id: "nl-lipsync-rasta-basket", role: "lipsync", beat: "basket" },
  { id: "nl-motion-tomato-basket", role: "motion", beat: "basket" },
] as const;

const PUNCHLINE_SILENCE_BEFORE_SECONDS = 0.8;
const PUNCHLINE_SILENCE_AFTER_SECONDS = 0.6;

export type FinishedGenerativeMedia = {
  videoUrl?: string;
  audioUrl?: string;
  durationSeconds?: number;
};

export type ComedyPictureSegment = {
  id: string;
  role: "motion" | "lipsync" | "hold";
  beat: string;
  videoUrl: string | null;
  audioUrl: string | null;
  startSeconds: number;
  durationSeconds: number;
};

export type ComedyMontagePlan = {
  picture: ComedyPictureSegment[];
  /** ffmpeg concat demuxer list. Holds are silence in the timeline, not files. */
  concatList: string;
  dialogue: Array<{ id: string; audioUrl: string; startSeconds: number; durationSeconds: number }>;
  music: { id: string; audioUrl: string | null; stopStartSeconds: number; stopEndSeconds: number } | null;
  unusedPricedIds: string[];
};

function voiceIdForLipsync(lipsyncId: string): string {
  return lipsyncId.replace("-lipsync-", "-voice-");
}

export function allowPaidStep(input: {
  spentHc: number;
  stepHc: number;
  maxHc?: number;
  alreadyRequested: boolean;
}): { ok: true; code: "OK" } | { ok: false; code: "ALREADY_REQUESTED" | "QUOTE_CAP_EXCEEDED" } {
  if (input.alreadyRequested) return { ok: false, code: "ALREADY_REQUESTED" };
  const maxHc = input.maxHc ?? COMEDY_QUOTE_MAX_HC;
  if (input.spentHc + Math.max(0, input.stepHc) > maxHc) {
    return { ok: false, code: "QUOTE_CAP_EXCEEDED" };
  }
  return { ok: true, code: "OK" };
}

export function assembleComedyMontage(input: {
  lines: GenerativeQuoteLine[];
  results: Record<string, FinishedGenerativeMedia>;
}): ComedyMontagePlan {
  const picture: ComedyPictureSegment[] = [];
  let cursor = 0;
  for (const shot of COMEDY_PICTURE_ORDER) {
    if (shot.id === "nl-lipsync-cheff-punchline") {
      picture.push({
        id: "hold-before-punchline",
        role: "hold",
        beat: "punchline",
        videoUrl: null,
        audioUrl: null,
        startSeconds: cursor,
        durationSeconds: PUNCHLINE_SILENCE_BEFORE_SECONDS,
      });
      cursor += PUNCHLINE_SILENCE_BEFORE_SECONDS;
    }
    const media = input.results[shot.id];
    const duration = media?.durationSeconds && media.durationSeconds > 0 ? media.durationSeconds : 0.1;
    const voice = shot.role === "lipsync" ? input.results[voiceIdForLipsync(shot.id)] : undefined;
    picture.push({
      id: shot.id,
      role: shot.role,
      beat: shot.beat,
      videoUrl: media?.videoUrl ?? null,
      audioUrl: voice?.audioUrl ?? null,
      startSeconds: cursor,
      durationSeconds: duration,
    });
    cursor += duration;
    if (shot.id === "nl-lipsync-cheff-punchline") {
      picture.push({
        id: "hold-after-punchline",
        role: "hold",
        beat: "punchline",
        videoUrl: null,
        audioUrl: null,
        startSeconds: cursor,
        durationSeconds: PUNCHLINE_SILENCE_AFTER_SECONDS,
      });
      cursor += PUNCHLINE_SILENCE_AFTER_SECONDS;
    }
  }

  const files = picture.filter((segment) => segment.role !== "hold" && segment.videoUrl);
  const dialogue = picture.flatMap((segment) => {
    if (segment.role !== "lipsync" || !segment.audioUrl) return [];
    return [
      {
        id: voiceIdForLipsync(segment.id),
        audioUrl: segment.audioUrl,
        startSeconds: segment.startSeconds,
        durationSeconds: segment.durationSeconds,
      },
    ];
  });
  const musicResult = input.results["nl-music-bed"];
  const misunderstanding = picture.find((segment) => segment.id === "nl-lipsync-cheff-misunderstanding");
  const afterPunch = picture.find((segment) => segment.id === "hold-after-punchline");
  const pricedIds = input.lines
    .filter((line) => !line.reuse && line.hc != null && line.hc > 0 && line.requests > 0)
    .map((line) => line.id);
  const used = new Set<string>([
    ...files.map((segment) => segment.id),
    ...dialogue.map((cue) => cue.id),
    ...(musicResult?.audioUrl ? ["nl-music-bed"] : []),
  ]);
  return {
    picture,
    concatList: files.map((segment) => `file '${segment.videoUrl}'`).join("\n"),
    dialogue,
    music: misunderstanding && afterPunch
      ? {
          id: "nl-music-bed",
          audioUrl: musicResult?.audioUrl ?? null,
          stopStartSeconds: misunderstanding.startSeconds,
          stopEndSeconds: afterPunch.startSeconds + afterPunch.durationSeconds,
        }
      : null,
    unusedPricedIds: pricedIds.filter((id) => !used.has(id)),
  };
}
