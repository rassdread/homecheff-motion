/**
 * Turns the one shared timeline into the existing mix, subtitle, and end-card inputs.
 * No provider call.
 */

import type { DuckingEnvelopeSeconds } from "@/lib/studio-audio-ducking";
import type { SegmentTransitionType } from "@/lib/segment-transition-types";
import type { StudioAudioMixPlan } from "@/lib/studio-audio-mix-timeline";
import type { SubtitleTrackEntry } from "@/types/studio-voice-execution";

/** One cue on the shared montage timeline. Existing media only. */
export type SharedTimelineCue = {
  kind:
    | "video"
    | "dialogue"
    | "narration"
    | "lipsync"
    | "music"
    | "sfx"
    | "ambient"
    | "subtitle"
    | "transition"
    | "end_card";
  sceneId: string | null;
  characterId: string | null;
  startSeconds: number;
  durationSeconds: number;
  label: string;
  assetUrl?: string | null;
};

export type SharedTimelineConsumption = {
  durationSeconds: number;
  video: SharedTimelineCue[];
  dialogue: SharedTimelineCue[];
  narration: SharedTimelineCue[];
  lipsync: SharedTimelineCue[];
  music: SharedTimelineCue[];
  sfx: SharedTimelineCue[];
  ambient: SharedTimelineCue[];
  subtitle: SharedTimelineCue[];
  endCard: SharedTimelineCue[];
  joins: Array<{
    fromSceneId: string;
    toSceneId: string;
    segmentTransition: SegmentTransitionType;
    generativeAllowed: boolean;
  }>;
};

export type TimedMediaCue = {
  url: string;
  startSeconds: number;
  durationSeconds: number;
  volume: number;
  cueId: string;
};

export type SharedTimelineRenderPlan = {
  durationSeconds: number;
  musicUrl: string | null;
  musicTrackId: string | null;
  ambientUrl: string | null;
  dialogue: TimedMediaCue[];
  sfx: TimedMediaCue[];
  duckingEnvelopes: DuckingEnvelopeSeconds[];
  subtitles: SubtitleTrackEntry[];
  endCard: SubtitleTrackEntry[];
  /** Bed volume before ducking. Omitted keeps the existing 0.34. */
  musicVolume?: number;
  lipsyncResults: Array<{
    characterId: string | null;
    sceneId: string | null;
    videoUrl: string;
    startSeconds: number;
    durationSeconds: number;
  }>;
};

function mediaUrl(cue: SharedTimelineCue): string | null {
  const url = cue.assetUrl?.trim() ?? "";
  if (url.startsWith("http") || url.startsWith("/") || url.startsWith("file:")) return url;
  return null;
}

function speechEnvelope(cue: SharedTimelineCue, musicGain: number): DuckingEnvelopeSeconds {
  return {
    startSeconds: cue.startSeconds,
    endSeconds: cue.startSeconds + Math.max(0.05, cue.durationSeconds),
    musicGain,
    ambienceGain: musicGain === 0 ? 0.4 : 0.55,
    attackSeconds: musicGain === 0 ? 0.02 : 0.08,
    releaseSeconds: 0.2,
  };
}

export function buildSharedTimelineRenderPlan(
  timeline: SharedTimelineConsumption
): SharedTimelineRenderPlan {
  const music = timeline.music.find((cue) => cue.label !== "stop" && mediaUrl(cue));
  const ambient = timeline.ambient.find((cue) => mediaUrl(cue));
  const dialogue = [...timeline.dialogue, ...timeline.narration].flatMap((cue, index) => {
    const url = mediaUrl(cue);
    if (!url) return [];
    return [
      {
        url,
        startSeconds: cue.startSeconds,
        durationSeconds: Math.max(0.05, cue.durationSeconds),
        volume: 1,
        cueId: `${cue.kind}-${index}`,
      },
    ];
  });
  const sfx = timeline.sfx.flatMap((cue, index) => {
    const url = mediaUrl(cue);
    if (!url) return [];
    return [
      {
        url,
        startSeconds: cue.startSeconds,
        durationSeconds: Math.max(0.05, cue.durationSeconds),
        volume: 0.45,
        cueId: `sfx-${index}`,
      },
    ];
  });
  const duckingEnvelopes = [
    ...timeline.dialogue.map((cue) => speechEnvelope(cue, 0.22)),
    ...timeline.narration.map((cue) => speechEnvelope(cue, 0.22)),
    ...timeline.music
      .filter((cue) => cue.label === "stop")
      .map((cue) => speechEnvelope(cue, 0)),
  ];
  const textCue = (cue: SharedTimelineCue): SubtitleTrackEntry | null => {
    const text = cue.label.trim();
    const dots = text.split(".").length - 1;
    if (!text || (!text.includes(" ") && dots >= 2)) return null;
    return {
      start: cue.startSeconds,
      end: cue.startSeconds + Math.max(0.05, cue.durationSeconds),
      text,
      sceneId: cue.sceneId ?? undefined,
    };
  };
  return {
    durationSeconds: timeline.durationSeconds,
    musicUrl: music ? mediaUrl(music) : null,
    musicTrackId: music && music.label.startsWith("fm_") ? music.label : null,
    ambientUrl: ambient ? mediaUrl(ambient) : null,
    dialogue,
    sfx,
    duckingEnvelopes,
    subtitles: timeline.subtitle.flatMap((cue) => {
      const row = textCue(cue);
      return row ? [row] : [];
    }),
    endCard: timeline.endCard.flatMap((cue) => {
      const row = textCue(cue);
      return row ? [row] : [];
    }),
    lipsyncResults: timeline.lipsync.flatMap((cue) => {
      const videoUrl = mediaUrl(cue);
      if (!videoUrl) return [];
      return [
        {
          characterId: cue.characterId,
          sceneId: cue.sceneId,
          videoUrl,
          startSeconds: cue.startSeconds,
          durationSeconds: cue.durationSeconds,
        },
      ];
    }),
  };
}

export function sharedTimelineHasRenderWork(plan: SharedTimelineRenderPlan): boolean {
  return Boolean(
    plan.musicUrl ||
      plan.ambientUrl ||
      plan.dialogue.length ||
      plan.sfx.length ||
      plan.subtitles.length ||
      plan.endCard.length
  );
}

export function mixPlanFromSharedTimeline(plan: SharedTimelineRenderPlan): StudioAudioMixPlan {
  const discrete = [...plan.dialogue, ...plan.sfx];
  return {
    totalDurationSeconds: Math.max(0.5, plan.durationSeconds),
    duckingMode: "music_under_voice",
    voiceVolume: 1,
    musicVolume: plan.musicVolume ?? 0.34,
    soundVolume: 0.22,
    musicFadeInSeconds: 0.35,
    musicFadeOutSeconds: 0.5,
    musicHardCut: false,
    voiceAudioUrl: null,
    musicAudioUrl: plan.musicUrl,
    soundAudioUrl: plan.ambientUrl,
    musicAssetName: plan.musicTrackId,
    soundAssetName: null,
    sceneSegments: [],
    mixReady: true,
    discreteSfx: discrete.map((cue) => ({
      cueId: cue.cueId,
      url: cue.url,
      startSeconds: cue.startSeconds,
      durationSeconds: cue.durationSeconds,
      volume: cue.volume,
      assetId: null,
    })),
    duckingEnvelopes: plan.duckingEnvelopes,
  };
}
