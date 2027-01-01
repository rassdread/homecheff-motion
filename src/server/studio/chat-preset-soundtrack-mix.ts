/**
 * Local mix of catalog music, matching ambience and Studio effects onto a silent preset clip.
 * 0 provider calls.
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mixStudioAudioLayers, muxStudioVideoWithMixedAudio } from "@/lib/studio-audio-mix-ffmpeg";
import { resolveFreeMusicAsset } from "@/lib/free-music/resolve-asset";
import { type PresetSoundtrack } from "@/lib/studio-preset-soundtrack";
import type { StudioAudioMixPlan } from "@/lib/studio-audio-mix-timeline";

function extFor(contentType: string, fallback: string): string {
  if (contentType.includes("wav")) return "wav";
  if (contentType.includes("ogg")) return "ogg";
  if (contentType.includes("flac")) return "flac";
  if (contentType.includes("mpeg") || contentType.includes("mp3")) return "mp3";
  return fallback;
}

export async function mixPresetSoundtrackOntoVideo(input: {
  video: Buffer;
  durationSeconds: number;
  soundtrack: PresetSoundtrack | null;
  ambience?: Buffer | null;
}): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "studio-preset-mix-"));
  try {
    const videoPath = join(dir, "clip.mp4");
    await writeFile(videoPath, input.video);
    let musicPath: string | null = null;
    if (input.soundtrack) {
      const music = await resolveFreeMusicAsset({ trackId: input.soundtrack.musicTrackId, kind: "master" });
      if (!music.ok) throw new Error("PRESET_SOUNDTRACK_UNAVAILABLE");
      musicPath = join(dir, `music.${extFor(music.contentType, "mp3")}`);
      await writeFile(musicPath, music.body);
    }
    let soundPath: string | null = null;
    if (input.ambience?.length) {
      soundPath = join(dir, "ambience.mp3");
      await writeFile(soundPath, input.ambience);
    } else if (input.soundtrack?.ambientTrackId) {
      const ambient = await resolveFreeMusicAsset({ trackId: input.soundtrack.ambientTrackId, kind: "master" });
      if (!ambient.ok) throw new Error("PRESET_SOUNDTRACK_UNAVAILABLE");
      soundPath = join(dir, `ambient.${extFor(ambient.contentType, "mp3")}`);
      await writeFile(soundPath, ambient.body);
    }
    if (!musicPath && !soundPath) throw new Error("PRESET_SOUNDTRACK_UNAVAILABLE");
    const discreteSfxPaths: string[] = [];
    const discreteSfx: NonNullable<StudioAudioMixPlan["discreteSfx"]> = [];
    for (const [index, cue] of (input.soundtrack?.sfx ?? []).entries()) {
      const source = join(process.cwd(), "public/studio/sfx/cinematic", cue.file);
      const dest = join(dir, `sfx-${index}.wav`);
      await writeFile(dest, await readFile(source));
      discreteSfxPaths.push(dest);
      discreteSfx.push({
        cueId: `preset-sfx-${index}`,
        url: dest,
        startSeconds: cue.startSeconds,
        durationSeconds: cue.durationSeconds,
        volume: cue.volume,
        assetId: cue.file,
      });
    }
    const mixedPath = join(dir, "mix.m4a");
    const hasMusic = Boolean(musicPath);
    const hasAmbience = Boolean(input.ambience?.length);
    const plan: StudioAudioMixPlan = {
      totalDurationSeconds: input.durationSeconds,
      duckingMode: hasMusic && hasAmbience ? "ambient_reduce" : "none",
      voiceVolume: 1,
      musicVolume: hasMusic ? (hasAmbience ? 0.52 : 0.62) : 0,
      soundVolume: hasAmbience ? (hasMusic ? 0.38 : 0.62) : 0.22,
      musicFadeInSeconds: 0.35,
      musicFadeOutSeconds: 0.55,
      musicHardCut: false,
      voiceAudioUrl: null,
      musicAudioUrl: musicPath,
      soundAudioUrl: soundPath,
      musicAssetName: input.soundtrack?.musicTrackId ?? null,
      soundAssetName: input.ambience?.length ? "generated-ambience" : input.soundtrack?.ambientTrackId ?? null,
      sceneSegments: [],
      mixReady: true,
      discreteSfx,
    };
    const mixed = await mixStudioAudioLayers({
      musicPath,
      soundPath,
      discreteSfxPaths,
      outputPath: mixedPath,
      plan,
    });
    if (!mixed.ok) throw new Error("PRESET_SOUNDTRACK_UNAVAILABLE");
    const outputPath = join(dir, "final.mp4");
    const muxed = await muxStudioVideoWithMixedAudio({
      videoPath,
      mixedAudioPath: mixedPath,
      outputPath,
      videoDurationSeconds: input.durationSeconds,
    });
    if (!muxed.ok) throw new Error("PRESET_SOUNDTRACK_UNAVAILABLE");
    return await readFile(outputPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
