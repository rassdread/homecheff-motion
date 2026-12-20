/**
 * Separate editable audio layers for a live production.
 * Changing a layer never starts a new image or motion job.
 */

import { musicRightsFor, type MusicSourceKind } from "@/lib/studio-music-rights";
import type { EventSfxCue } from "@/lib/studio-event-sfx";

export type AudioLayerId = "dialogue" | "sfx" | "music_preview" | "music_standalone" | "commercial";

export type AudioLayerState = {
  dialogueVolume: number;
  sfxVolume: number;
  musicPreviewVolume: number;
  standaloneMusicVolume: number;
  cues: EventSfxCue[];
  musicReturnAfterCueId: string | null;
};

export function defaultAudioLayers(cues: EventSfxCue[] = []): AudioLayerState {
  return {
    dialogueVolume: 1,
    sfxVolume: 0.85,
    musicPreviewVolume: 0.28,
    standaloneMusicVolume: 0.14,
    cues,
    musicReturnAfterCueId: cues.find((cue) => cue.family === "reggae_drumfill")?.id ?? null,
  };
}

export function pictureRegenForAudioLayerChange(): false {
  return false;
}

export function tiktokPreviewMayBakeIntoMp4(source: MusicSourceKind): boolean {
  return musicRightsFor(source).bakeIntoDownloadableMp4;
}

export function previewPlaybackAllowed(source: MusicSourceKind): boolean {
  return musicRightsFor(source).analysis.previewPlayback;
}
