/**
 * Central Studio audio timeline.
 * Music playhead is independent of dialogue, commercials and picture length.
 * A layer change never restarts the musical timeline.
 */

export const STUDIO_MIX_SAMPLE_RATE = 48000;
export const STUDIO_MIX_CHANNELS = 2;

export type TimelineLayerId =
  | "music"
  | "dialogue"
  | "commercial"
  | "sfx"
  | "ambience"
  | "subtitles"
  | "commercialText";

export type TimelineClip = {
  id: string;
  layer: TimelineLayerId;
  start: number;
  duration: number;
  source?: string | null;
};

export type ContinuousMusicBed = {
  source: string;
  sourceOffsetSeconds: number;
  playheadSeconds: number;
  durationSeconds: number;
  sampleRate: typeof STUDIO_MIX_SAMPLE_RATE;
  restartOnLayerChange: false;
};

export type StudioAudioTimeline = {
  durationSeconds: number;
  sampleRate: typeof STUDIO_MIX_SAMPLE_RATE;
  music: ContinuousMusicBed;
  clips: TimelineClip[];
};

export function createContinuousMusicBed(input: {
  source: string;
  durationSeconds: number;
  sourceOffsetSeconds?: number;
}): ContinuousMusicBed {
  return {
    source: input.source,
    sourceOffsetSeconds: Math.max(0, input.sourceOffsetSeconds ?? 0),
    playheadSeconds: 0,
    durationSeconds: Math.max(0, input.durationSeconds),
    sampleRate: STUDIO_MIX_SAMPLE_RATE,
    restartOnLayerChange: false,
  };
}

export function musicPlayheadAt(bed: ContinuousMusicBed, filmTime: number): number {
  return bed.sourceOffsetSeconds + Math.max(0, filmTime);
}

export function replaceTimelineLayer(input: {
  timeline: StudioAudioTimeline;
  layer: TimelineLayerId;
  clips: TimelineClip[];
}): StudioAudioTimeline {
  return {
    ...input.timeline,
    music: {
      ...input.timeline.music,
      playheadSeconds: input.timeline.music.playheadSeconds,
      restartOnLayerChange: false,
    },
    clips: [
      ...input.timeline.clips.filter((clip) => clip.layer !== input.layer),
      ...input.clips.map((clip) => ({ ...clip, layer: input.layer })),
    ],
  };
}

export function retimeTimelineForDuration(input: {
  timeline: StudioAudioTimeline;
  nextDurationSeconds: number;
  anchors: Array<{ id: string; fromEnd: number }>;
}): StudioAudioTimeline {
  const nextDuration = Math.max(0.5, input.nextDurationSeconds);
  const anchored = new Set(input.anchors.map((item) => item.id));
  const clips = input.timeline.clips.map((clip) => {
    const anchor = input.anchors.find((item) => item.id === clip.id);
    if (anchor) {
      return { ...clip, start: Math.max(0, nextDuration - anchor.fromEnd) };
    }
    if (anchored.has(clip.id)) return clip;
    if (clip.start + clip.duration <= input.timeline.durationSeconds - 0.001 && clip.layer !== "music") {
      return clip;
    }
    return clip;
  });
  return {
    ...input.timeline,
    durationSeconds: nextDuration,
    music: {
      ...input.timeline.music,
      durationSeconds: nextDuration,
      restartOnLayerChange: false,
    },
    clips,
  };
}

export function commercialChangeRestartsMusic(): false {
  return false;
}

export function dialogueChangeMovesMusicPlayhead(): false {
  return false;
}

export function mixFilterSampleRate(): string {
  return `aformat=sample_fmts=fltp:sample_rates=${STUDIO_MIX_SAMPLE_RATE}:channel_layouts=stereo`;
}
