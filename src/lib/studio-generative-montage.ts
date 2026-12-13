/**
 * Decides which finished files become the picture and which become the soundtrack.
 * The shared-timeline mix does not insert a lipsync video into the picture.
 * This plan is the concat order. It does not call a provider.
 */

import { buildComedyProductionQuote, COMEDY_QUOTE_MAX_HC, type GenerativeQuoteLine } from "@/lib/studio-generative-chat";
import type { SharedTimelineConsumption, SharedTimelineCue } from "@/lib/studio-shared-timeline-render";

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

/** The shared mixer merges ducks that sit within 0.25s. This gap keeps the stop from swallowing the lines beside it. */
const MUSIC_STOP_INSET_SECONDS = 0.3;

/**
 * The paid bed is longer than its audible bars. Looping the silent tail
 * mutes the picture for about half a second. 150 is above that tail and
 * below a normal bar on 16-bit mono.
 */
const MUSIC_TAIL_RMS = 150;

/** Last moment that is still music, so a loop does not repeat the silent tail. */
export function audibleMusicEndSeconds(samples: Int16Array, sampleRate: number): number {
  const window = Math.max(1, Math.round(sampleRate * 0.1));
  if (samples.length <= window) return samples.length / Math.max(1, sampleRate);
  for (let start = samples.length - window; start >= 0; start -= window) {
    let sum = 0;
    const end = Math.min(samples.length, start + window);
    for (let index = start; index < end; index += 1) {
      const sample = samples[index] ?? 0;
      sum += sample * sample;
    }
    if (Math.sqrt(sum / (end - start)) >= MUSIC_TAIL_RMS) return end / sampleRate;
  }
  return samples.length / sampleRate;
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

export function buildComedySharedTimeline(input: {
  plan: ComedyMontagePlan;
  spokenByVoiceId: Record<string, string>;
  endCardText: string;
  endCardSeconds: number;
}): SharedTimelineConsumption {
  const last = input.plan.picture.at(-1);
  const storySeconds = last ? last.startSeconds + last.durationSeconds : 0;
  const endSeconds = Math.max(0.5, input.endCardSeconds);
  const durationSeconds = storySeconds + endSeconds;
  const stopStart = (input.plan.music?.stopStartSeconds ?? 0) + MUSIC_STOP_INSET_SECONDS;
  const stopEnd = Math.max(stopStart + 0.05, (input.plan.music?.stopEndSeconds ?? stopStart) - MUSIC_STOP_INSET_SECONDS);
  return {
    durationSeconds,
    video: [],
    dialogue: input.plan.dialogue.map((row) =>
      cue("dialogue", row.startSeconds, row.durationSeconds, input.spokenByVoiceId[row.id] ?? row.id, row.audioUrl)
    ),
    narration: [],
    lipsync: [],
    music: input.plan.music?.audioUrl
      ? [
          cue("music", 0, durationSeconds, "instrumental-reggae-dub", input.plan.music.audioUrl),
          cue("music", stopStart, Math.max(0.05, stopEnd - stopStart), "stop"),
        ]
      : [],
    sfx: [],
    ambient: [],
    subtitle: input.plan.dialogue.flatMap((row) => {
      const text = input.spokenByVoiceId[row.id]?.trim();
      if (!text) return [];
      return [cue("subtitle", row.startSeconds, row.durationSeconds, text)];
    }),
    endCard: input.endCardText.trim()
      ? [cue("end_card", storySeconds, endSeconds, input.endCardText.trim())]
      : [],
    joins: [],
  };
}

export function selectComedyMotionPlates(input: {
  locations: Array<{ name: string; category: string; referenceImageUrl: string }>;
  props: Array<{ name: string; category: string; referenceImageUrl: string }>;
}): { garden: string | null; basket: string | null } {
  const garden = input.locations.find(
    (row) => row.category === "garden" || /\b(tuin|garden)\b/i.test(row.name)
  );
  const basket = input.props.find((row) =>
    /\b(tomaat|tomato|mand|basket|paprika|pepper|peper)\b/i.test(`${row.name} ${row.category}`)
  );
  return {
    garden: garden?.referenceImageUrl?.trim() || null,
    basket: basket?.referenceImageUrl?.trim() || null,
  };
}

export type ComedyCustomerSegment = {
  id: string;
  role: string;
  startSeconds: number;
  durationSeconds: number;
  text: string | null;
};

export type ComedyCustomerMontage = {
  productionHc: number;
  stillHc: number;
  totalHc: number;
  musicVolume: number;
  endCardSeconds: number;
  endCardText: string;
  version: number;
  segments: ComedyCustomerSegment[];
};

/** Timeline the customer editor shows. Built from the stored step durations, not from placeholder images. */
export function describeComedyCustomerMontage(input: {
  steps: Record<string, { status?: string; durationSeconds?: number; videoUrl?: string; audioUrl?: string }>;
  musicVolume: number;
  endCardSeconds: number;
  version?: number;
  spentHc: number;
  stillHc?: number;
}): ComedyCustomerMontage {
  const quote = buildComedyProductionQuote("nl");
  const results: Record<string, FinishedGenerativeMedia> = {};
  for (const [id, step] of Object.entries(input.steps)) {
    if (step.status && step.status !== "done") continue;
    results[id] = {
      videoUrl: step.videoUrl,
      audioUrl: step.audioUrl,
      durationSeconds: step.durationSeconds,
    };
  }
  const plan = assembleComedyMontage({ lines: quote.lines, results });
  const stillHc = input.stillHc ?? 0;
  return {
    productionHc: input.spentHc,
    stillHc,
    totalHc: input.spentHc + stillHc,
    musicVolume: input.musicVolume,
    endCardSeconds: input.endCardSeconds,
    endCardText: quote.endCard,
    version: input.version ?? 1,
    segments: plan.picture.map((segment) => {
      const voiceId = segment.role === "lipsync" ? voiceIdForLipsync(segment.id) : null;
      const spoken = voiceId
        ? quote.lines.find((line) => line.id === voiceId)?.spokenText ?? null
        : null;
      return {
        id: segment.id,
        role: segment.role,
        startSeconds: segment.startSeconds,
        durationSeconds: segment.durationSeconds,
        text: spoken,
      };
    }),
  };
}
