/**
 * Separate editable audio layers for a live production.
 * Changing a layer never starts a new image or motion job.
 */

import { musicRightsFor, type MusicSourceKind } from "@/lib/studio-music-rights";
import type { EventSfxCue } from "@/lib/studio-event-sfx";

export type AudioLayerId = "dialogue" | "sfx" | "music_preview" | "music_standalone" | "commercial";

export type ProductionAudioLayer =
  | "dialogue"
  | "character"
  | "narration"
  | "commercial"
  | "music"
  | "sfx"
  | "ambience"
  | "master";

export type ProductionAudioStems = Record<ProductionAudioLayer, string | null>;

export type AudioLayerState = {
  dialogueVolume: number;
  sfxVolume: number;
  musicPreviewVolume: number;
  standaloneMusicVolume: number;
  cues: EventSfxCue[];
  musicReturnAfterCueId: string | null;
};

export const RECOMMENDED_PREVIEW_BALANCE = {
  dialogueVolume: 1,
  sfxVolume: 1,
  musicPreviewVolume: 0.07,
  standaloneMusicVolume: 0.18,
  duckedPreviewVolume: 0.032,
  punchlinePreviewVolume: 0.02,
  speechDuckDb: 16,
} as const;

export function defaultAudioLayers(cues: EventSfxCue[] = []): AudioLayerState {
  return {
    dialogueVolume: RECOMMENDED_PREVIEW_BALANCE.dialogueVolume,
    sfxVolume: RECOMMENDED_PREVIEW_BALANCE.sfxVolume,
    musicPreviewVolume: RECOMMENDED_PREVIEW_BALANCE.musicPreviewVolume,
    standaloneMusicVolume: RECOMMENDED_PREVIEW_BALANCE.standaloneMusicVolume,
    cues,
    musicReturnAfterCueId: cues.find((cue) => cue.family === "reggae_drumfill")?.id ?? null,
  };
}

export function previewMusicVolumeAt(input: {
  time: number;
  speechWindows: Array<{ start: number; end: number; punchline?: boolean }>;
  baseVolume?: number;
  musicEnabled?: boolean;
}): number {
  if (input.musicEnabled === false) return 0;
  const base = input.baseVolume ?? RECOMMENDED_PREVIEW_BALANCE.musicPreviewVolume;
  const hit = input.speechWindows.find((window) => input.time >= window.start - 0.04 && input.time <= window.end + 0.08);
  if (!hit) return base;
  if (hit.punchline) return Math.min(base, RECOMMENDED_PREVIEW_BALANCE.punchlinePreviewVolume);
  return Math.min(base, RECOMMENDED_PREVIEW_BALANCE.duckedPreviewVolume);
}

export function previewVolumeAppliesOnlyInStudio(source: MusicSourceKind): boolean {
  return source === "tiktok_cml";
}

export function pictureRegenForAudioLayerChange(): false {
  return false;
}

/** Replacing one spoken layer must leave music, effects and ambience untouched. */
export function replaceDialogueKeepingLayers(input: {
  changedLayer: "dialogue" | "character" | "narration" | "commercial";
  nextStem: string;
  layers: ProductionAudioStems;
}): ProductionAudioStems {
  return {
    ...input.layers,
    [input.changedLayer]: input.nextStem,
    music: input.layers.music,
    sfx: input.layers.sfx,
    ambience: input.layers.ambience,
    master: null,
  };
}

export function dialogueReplacementKeepsBed(before: ProductionAudioStems, after: ProductionAudioStems): boolean {
  return before.music === after.music && before.sfx === after.sfx && before.ambience === after.ambience;
}

export function tiktokPreviewMayBakeIntoMp4(source: MusicSourceKind): boolean {
  return musicRightsFor(source).bakeIntoDownloadableMp4;
}

export function previewPlaybackAllowed(source: MusicSourceKind): boolean {
  return musicRightsFor(source).analysis.previewPlayback;
}
