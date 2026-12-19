/**
 * Existing Free Music catalog selection for the comedy bed.
 * No new music generation. Not a reggae recording: the catalog has none.
 */

import { canSelectCatalogTrack } from "@/lib/free-music/admit-track";
import { getFreeMusicTrackById } from "@/lib/free-music/registry";
import type { OrchestratorTimelineCue } from "@/lib/studio-orchestrator-execution";

export const COMEDY_MUSIC_TRACK_ID = "fm_oga_funked_up";
export const COMEDY_AMBIENT_TRACK_ID = "fm_oga_forest_ambience";

export type CatalogSoundtrackCue = {
  trackId: string;
  title: string;
  artist: string;
  assetUrl: string;
  licenseClass: string;
  commercialUseAllowed: boolean;
  contentIdRisk: string;
  reggae: false;
};

export type ComedySoundtrackSelection = {
  music: CatalogSoundtrackCue;
  ambient: CatalogSoundtrackCue;
};

function readCue(trackId: string): CatalogSoundtrackCue | null {
  const track = getFreeMusicTrackById(trackId);
  const assetUrl = track?.sourceDownloadUrl?.trim() ?? "";
  if (!track || !assetUrl.startsWith("http") || !canSelectCatalogTrack(track)) return null;
  return {
    trackId: track.trackId,
    title: track.title,
    artist: track.artist,
    assetUrl,
    licenseClass: track.licenseClass,
    commercialUseAllowed: track.commercialUseAllowed === true,
    contentIdRisk: track.contentIdRisk,
    reggae: false,
  };
}

/** Funked Up is the closest cleared instrumental groove. Forest Ambience is the garden bed. */
export function selectComedySoundtrack(): ComedySoundtrackSelection | null {
  const music = readCue(COMEDY_MUSIC_TRACK_ID);
  const ambient = readCue(COMEDY_AMBIENT_TRACK_ID);
  if (!music || !ambient) return null;
  return { music, ambient };
}

export function comedySoundtrackCues(input: {
  durationSeconds: number;
  discoveryStartSeconds: number;
  discoveryDurationSeconds: number;
}): OrchestratorTimelineCue[] {
  const selected = selectComedySoundtrack();
  if (!selected) return [];
  const duration = Math.max(0.5, input.durationSeconds);
  const stopStart = Math.max(0, input.discoveryStartSeconds);
  const stopDuration = Math.max(0.2, input.discoveryDurationSeconds);
  return [
    {
      kind: "music",
      sceneId: null,
      characterId: null,
      startSeconds: 0,
      durationSeconds: duration,
      label: selected.music.trackId,
      assetUrl: selected.music.assetUrl,
    },
    {
      kind: "music",
      sceneId: null,
      characterId: null,
      startSeconds: stopStart,
      durationSeconds: Math.min(stopDuration, Math.max(0.2, duration - stopStart)),
      label: "stop",
    },
    {
      kind: "ambient",
      sceneId: null,
      characterId: null,
      startSeconds: 0,
      durationSeconds: duration,
      label: selected.ambient.trackId,
      assetUrl: selected.ambient.assetUrl,
    },
  ];
}
