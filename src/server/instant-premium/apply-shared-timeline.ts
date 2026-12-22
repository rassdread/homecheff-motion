/**
 * Worker merge step: place the shared timeline with the existing mix and burn tools.
 * Missing optional media is skipped. No provider call.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { mixStudioAudioLayers, muxStudioVideoWithMixedAudio } from "@/lib/studio-audio-mix-ffmpeg";
import {
  buildSharedTimelineRenderPlan,
  mixPlanFromSharedTimeline,
  sharedTimelineHasRenderWork,
  type SharedTimelineRenderPlan,
} from "@/lib/studio-shared-timeline-render";
import type { SharedTimelineConsumption } from "@/lib/studio-shared-timeline-render";
import { burnStudioEndCard, burnStudioNarrationSubtitles } from "@/lib/studio-voice-ffmpeg";
import { sanitizeOverlayError } from "@/lib/video-ffmpeg-capability";
import { probeVideoSegment } from "@/server/instant-premium/segment-transition";

export type SharedTimelineApplyResult = {
  outputVideoPath: string;
  audioMixed: boolean;
  subtitleBurned: boolean;
  endCardBurned: boolean;
  musicTrackId: string | null;
  lipsyncResultCount: number;
  warnings: string[];
};

async function materializeAsset(source: string, dest: string): Promise<string> {
  if (!source.startsWith("http")) {
    await fs.access(source);
    return source;
  }
  const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
  const response = await downloadStudioMedia(source);
  if (!response.ok) {
    throw new Error(`asset_download_failed_${response.status}`);
  }
  await fs.writeFile(dest, Buffer.from(await response.arrayBuffer()));
  return dest;
}

export async function applySharedTimelineToMergedVideo(params: {
  mergedVideoPath: string;
  workDir: string;
  timeline: SharedTimelineConsumption;
  width: number;
  height: number;
  skipAudio?: boolean;
  skipSubtitles?: boolean;
  musicVolume?: number;
}): Promise<SharedTimelineApplyResult> {
  const probed = await probeVideoSegment(params.mergedVideoPath);
  const plan: SharedTimelineRenderPlan = {
    ...buildSharedTimelineRenderPlan(params.timeline),
    durationSeconds: probed?.durationSec ?? params.timeline.durationSeconds,
    musicVolume: params.musicVolume,
  };
  const warnings: string[] = [];
  let currentPath = params.mergedVideoPath;
  let audioMixed = false;
  let subtitleBurned = false;
  let endCardBurned = false;

  if (!sharedTimelineHasRenderWork(plan)) {
    return {
      outputVideoPath: currentPath,
      audioMixed,
      subtitleBurned,
      endCardBurned,
      musicTrackId: plan.musicTrackId,
      lipsyncResultCount: plan.lipsyncResults.length,
      warnings,
    };
  }

  await fs.mkdir(params.workDir, { recursive: true });

  if (!params.skipAudio && (plan.musicUrl || plan.ambientUrl || plan.dialogue.length || plan.sfx.length)) {
    try {
      const musicPath = plan.musicUrl
        ? await materializeAsset(plan.musicUrl, path.join(params.workDir, "timeline-music.bin"))
        : null;
      const ambientPath = plan.ambientUrl
        ? await materializeAsset(plan.ambientUrl, path.join(params.workDir, "timeline-ambient.bin"))
        : null;
      const discrete = [...plan.dialogue, ...plan.sfx];
      const discretePaths: string[] = [];
      for (let index = 0; index < discrete.length; index += 1) {
        discretePaths.push(
          await materializeAsset(discrete[index]!.url, path.join(params.workDir, `timeline-cue-${index}.bin`))
        );
      }
      const mixedAudioPath = path.join(params.workDir, "timeline-mixed-audio.aac");
      const mix = await mixStudioAudioLayers({
        musicPath,
        soundPath: ambientPath,
        discreteSfxPaths: discretePaths,
        outputPath: mixedAudioPath,
        plan: mixPlanFromSharedTimeline(plan),
      });
      if (!mix.ok) {
        warnings.push(sanitizeOverlayError(mix.message));
      } else {
        const withAudioPath = path.join(params.workDir, "final-with-timeline-audio.mp4");
        const mux = await muxStudioVideoWithMixedAudio({
          videoPath: currentPath,
          mixedAudioPath,
          outputPath: withAudioPath,
          videoDurationSeconds: plan.durationSeconds,
        });
        if (mux.ok) {
          currentPath = withAudioPath;
          audioMixed = true;
        } else {
          warnings.push(sanitizeOverlayError(mux.message));
        }
      }
    } catch (error) {
      warnings.push(sanitizeOverlayError(error instanceof Error ? error.message : "Timeline audio failed."));
    }
  }

  if (!params.skipSubtitles && plan.subtitles.length > 0) {
    const withSubsPath = path.join(params.workDir, "final-with-timeline-subs.mp4");
    const burn = await burnStudioNarrationSubtitles({
      inputVideoPath: currentPath,
      outputVideoPath: withSubsPath,
      entries: plan.subtitles,
      width: params.width,
      height: params.height,
      workDir: params.workDir,
    });
    if (burn.ok) {
      currentPath = withSubsPath;
      subtitleBurned = true;
    } else {
      warnings.push(sanitizeOverlayError(burn.message));
    }
  }

  if (plan.endCard.length > 0) {
    const endCardDir = path.join(params.workDir, "end-card");
    await fs.mkdir(endCardDir, { recursive: true });
    const withCardPath = path.join(params.workDir, "final-with-timeline-end-card.mp4");
    const burn = await burnStudioEndCard({
      inputVideoPath: currentPath,
      outputVideoPath: withCardPath,
      entries: plan.endCard,
      width: params.width,
      height: params.height,
      workDir: endCardDir,
    });
    if (burn.ok) {
      currentPath = withCardPath;
      endCardBurned = true;
    } else {
      warnings.push(sanitizeOverlayError(burn.message));
    }
  }

  return {
    outputVideoPath: currentPath,
    audioMixed,
    subtitleBurned,
    endCardBurned,
    musicTrackId: plan.musicTrackId,
    lipsyncResultCount: plan.lipsyncResults.length,
    warnings,
  };
}
