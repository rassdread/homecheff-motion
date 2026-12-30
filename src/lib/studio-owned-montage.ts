import type { LiveProductionState, LiveShotState } from "@/server/studio/live-montage-job";
import type { LiveSubtitleCue } from "@/lib/studio-live-subtitles";

export type OwnedMontageRequest = {
  videoAssetIds: string[];
  audioAssetIds: string[];
  message: string;
};

export function legacyMontageAudio(input: { audioAssetId?: string | null; musicAssetId?: string | null; sfxAssetId?: string | null }, message: string) {
  const audioAssetIds: string[] = [];
  const lines = [message];
  for (const [assetId, role] of [[input.audioAssetId, "dialoog scène 1"], [input.musicAssetId, "muziek"], [input.sfxAssetId, "effect scène 1"]] as const) {
    if (assetId) lines.push(`Audio ${audioAssetIds.push(assetId)}: ${role}`);
  }
  return { audioAssetIds, message: lines.join("\n") };
}

const ID = /^[A-Za-z0-9_-]{1,120}$/;
const SOURCE = /^studio-library:([A-Za-z0-9_-]{1,120}):([a-f0-9]{64})$/;
export const OWNED_MONTAGE_FORMAT = {
  schema: 1, width: 1080, height: 1920, fps: 24, fit: "contain", codec: "h264", audioCodec: "aac",
  transition: "cut", branding: "studio", endCard: "studio",
} as const;

export function ownedMontageSource(assetId: string, version: string): string {
  return `studio-library:${assetId}:${version}`;
}

export function parseOwnedMontageSource(reference: string) {
  const match = SOURCE.exec(reference);
  return match ? { assetId: match[1]!, version: match[2]! } : null;
}

/** Unassigned audio defaults to dialogue in scene 1 only when there is exactly one file. */
export function planOwnedMontage(input: OwnedMontageRequest) {
  if (!Array.isArray(input.videoAssetIds) || !Array.isArray(input.audioAssetIds) || !input.videoAssetIds.length ||
      input.videoAssetIds.length > 12 || input.audioAssetIds.length > 24 ||
      [...input.videoAssetIds, ...input.audioAssetIds].some((id) => typeof id !== "string" || !ID.test(id)) ||
      typeof input.message !== "string" || input.message.length > 4_000) throw new Error("INVALID_MONTAGE_INPUT");
  const scenes = input.videoAssetIds.map((video) => ({
    video, dialogue: null as string | null, effects: [] as string[],
    dialogueSpeaker: null as string | null, subtitles: [] as LiveSubtitleCue[], continuityGroup: undefined as string | undefined,
  }));
  let music: string | null = null;
  const assignments = new Set<number>();
  const getScene = (value: string) => {
    const scene = scenes[Number(value) - 1];
    if (!scene) throw new Error("INVALID_MONTAGE_SCENE");
    return scene;
  };
  for (const line of input.message.split(/\r?\n/).map((text) => text.trim()).filter(Boolean)) {
    if (/^audio\s/i.test(line)) {
      const match = /^audio\s+(\d+)\s*:\s*(muziek|dialoog sc[eè]ne (\d+)(?:\s+\(([\p{L}\d _-]{1,60})\))?|effect sc[eè]ne (\d+))$/iu.exec(line);
      if (!match) throw new Error("INVALID_MONTAGE_AUDIO_ASSIGNMENT");
      const number = Number(match[1]);
      const id = input.audioAssetIds[number - 1];
      if (!id || assignments.has(number)) throw new Error("INVALID_MONTAGE_AUDIO_ASSIGNMENT");
      assignments.add(number);
      if (match[3]) {
        const scene = getScene(match[3]);
        if (scene.dialogue) throw new Error("INVALID_MONTAGE_AUDIO_ASSIGNMENT");
        scene.dialogue = id;
        scene.dialogueSpeaker = match[4]?.trim() || null;
      } else if (match[5]) {
        getScene(match[5]).effects.push(id);
      } else {
        if (music) throw new Error("INVALID_MONTAGE_AUDIO_ASSIGNMENT");
        music = id;
      }
    } else if (/^ondertiteling\s+sc[eè]ne\s/i.test(line)) {
      const match = /^ondertiteling sc[eè]ne (\d+)\s+(\d+(?:[.,]\d{1,3})?)-(\d+(?:[.,]\d{1,3})?)\s*:\s*(.{1,68})$/iu.exec(line);
      if (!match || /[{}\\]/.test(match[4]!)) throw new Error("INVALID_MONTAGE_CAPTION");
      const start = Number(match[2]!.replace(",", ".")), end = Number(match[3]!.replace(",", "."));
      if (end <= start) throw new Error("INVALID_MONTAGE_CAPTION");
      getScene(match[1]!).subtitles.push({ start, end, text: match[4]! });
    } else if (/^continu[iï]teit\s/i.test(line)) {
      const match = /^continu[iï]teit\s+(\d+(?:\s*,\s*\d+)+)\s*:\s*([\p{L}\d _-]{1,80})$/iu.exec(line);
      if (!match) throw new Error("INVALID_MONTAGE_CONTINUITY");
      for (const index of match[1]!.split(",")) {
        const scene = getScene(index);
        if (scene.continuityGroup) throw new Error("INVALID_MONTAGE_CONTINUITY");
        scene.continuityGroup = match[2]!.trim().toLowerCase();
      }
    }
  }
  if (!assignments.size && input.audioAssetIds.length === 1) scenes[0]!.dialogue = input.audioAssetIds[0]!;
  else if (assignments.size !== input.audioAssetIds.length) throw new Error("INVALID_MONTAGE_AUDIO_ASSIGNMENT");
  for (const scene of scenes) {
    scene.subtitles.sort((a, b) => a.start - b.start);
    if (scene.subtitles.some((cue, i) => i > 0 && scene.subtitles[i - 1]!.end > cue.start)) throw new Error("INVALID_MONTAGE_CAPTION");
  }
  return { scenes, music };
}

export function ownedMontageCaptionCues(shots: readonly LiveShotState[]): LiveSubtitleCue[] {
  let offset = 0;
  return shots.flatMap((shot) => {
    const start = offset;
    offset += shot.seconds;
    return (shot.captionCues ?? []).map((cue) => ({ ...cue, start: cue.start + start, end: cue.end + start }));
  });
}

export function withOwnedMontageCaptionCorrection(shots: LiveShotState[], cues: LiveSubtitleCue[]): LiveShotState[] {
  const expected = ownedMontageCaptionCues(shots);
  if (expected.length !== cues.length || expected.some((cue, i) =>
    Math.abs(cue.start - cues[i]!.start) > 0.001 || Math.abs(cue.end - cues[i]!.end) > 0.001)) {
    throw new Error("CAPTIONS_TIMELINE_MISMATCH");
  }
  let index = 0;
  return shots.map((shot) => ({ ...shot, captionCues: (shot.captionCues ?? []).map((cue) => ({ ...cue, text: cues[index++]!.text })) }));
}

/** Snapshot exactly what rendered, never a reconstruction from an export or a chat prompt. */
export function liveMontageTimelineSnapshot(state: LiveProductionState) {
  let startSeconds = 0;
  return {
    schema: 1,
    title: state.title,
    format: state.ownedMontage ?? { schema: 1, width: 1080, height: 1920, fps: 24 },
    shots: state.shots.map((shot) => {
      const start = startSeconds;
      startSeconds += shot.seconds;
      return { ...shot, startSeconds: start, endSeconds: startSeconds };
    }),
    music: state.music ?? null, musicIntent: state.musicIntent ?? null, standaloneMusicUrl: state.standaloneMusicUrl ?? null,
    musicVolumeAdjusted: state.musicVolumeAdjusted ?? null,
    audioLayers: state.audioLayers ?? null, sfxCues: state.sfxCues ?? [],
    srt: state.srt ?? "", durationSeconds: state.durationSeconds ?? null,
    styleEdit: state.styleEdit ?? null, endCard: state.endCard ?? false,
    endCardSeconds: state.localEndCardSeconds ?? null, endCardText: state.localEndCardText ?? null, commercialText: state.commercialText ?? false,
    followCta: state.followCta ?? false, followCtaText: state.followCtaText ?? null,
    seriesIdentity: state.seriesIdentity ?? null, previewKind: state.previewKind ?? null,
  };
}

export function restoreOwnedVersionTimeline(state: LiveProductionState, value: unknown): LiveProductionState {
  const timeline = value as ReturnType<typeof liveMontageTimelineSnapshot> | undefined;
  if (!state.ownedMontage || !timeline || timeline.schema !== 1 || timeline.format?.schema !== 1 ||
      !Array.isArray(timeline.shots) || !timeline.shots.length ||
      timeline.shots.some((shot) => typeof shot.motionUrl !== "string" || !parseOwnedMontageSource(shot.motionUrl) ||
        !Number.isFinite(shot.seconds) || shot.seconds <= 0 ||
        (shot.speechUrl && !parseOwnedMontageSource(shot.speechUrl)))) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
  return {
    ...state, title: timeline.title || state.title, shots: timeline.shots.map(({ startSeconds, endSeconds, ...shot }) => {
      if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || Math.abs(endSeconds - startSeconds - shot.seconds) > 0.0001) {
        throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
      }
      return shot;
    }),
    music: timeline.music, musicIntent: timeline.musicIntent ?? undefined, standaloneMusicUrl: timeline.standaloneMusicUrl ?? undefined,
    musicVolumeAdjusted: timeline.musicVolumeAdjusted ?? Boolean(timeline.audioLayers && timeline.standaloneMusicUrl),
    audioLayers: timeline.audioLayers ?? undefined, sfxCues: timeline.sfxCues,
    srt: timeline.srt, durationSeconds: timeline.durationSeconds ?? undefined, styleEdit: timeline.styleEdit ?? undefined,
    endCard: timeline.endCard, localEndCardSeconds: timeline.endCardSeconds ?? undefined, localEndCardText: timeline.endCardText ?? undefined,
    commercialText: timeline.commercialText, followCta: timeline.followCta, followCtaText: timeline.followCtaText ?? undefined,
    seriesIdentity: timeline.seriesIdentity ?? undefined, previewKind: timeline.previewKind ?? undefined,
  };
}
