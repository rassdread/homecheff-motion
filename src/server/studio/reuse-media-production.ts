/**
 * Assembles a vertical video from media the customer already uploaded.
 * Uses the existing slideshow renderer and the shared-timeline mix.
 * No image, voice, music, motion, or lipsync provider call.
 */

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { resolvePublicBlobUrlByPathname } from "@/lib/vercel-blob-config";
import {
  buildReuseMediaTimeline,
  productionKeyOwnedBy,
  reuseRequestsSubtitles,
  type ReuseMediaAdjustment,
} from "@/lib/studio-reuse-media-request";
import { buildSubtitleEntriesFromTranscriptWords } from "@/lib/studio-subtitle-track";
import { selectSttProvider } from "@/server/studio/speech/stt-provider";
import { meterElevenLabsStt } from "@/server/provider-cost/studio-cost-metering";
import type { SubtitleTrackEntry } from "@/types/studio-voice-execution";
import { resolveFfmpegForTextOverlay, runFfmpegCapture } from "@/lib/video-ffmpeg-capability";
import { applySharedTimelineToMergedVideo } from "@/server/instant-premium/apply-shared-timeline";
import { renderSlideshowVideo } from "@/server/publish/publish-story-render";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import type { Prisma } from "@prisma/client";

const PORTRAIT_W = 1080;
const PORTRAIT_H = 1920;

export type ReuseMediaSettings = {
  imageKeys: string[];
  voiceKey: string | null;
  musicKey: string | null;
  subtitleText: string | null;
  endCardText: string | null;
  musicVolume: number;
  endCardSeconds: number;
};

export type ReuseMediaProductionResult = {
  ok: true;
  projectId: string;
  exportId: string;
  exportUrl: string;
  storageKey: string;
  version: number;
  previousExportUrl: string | null;
  creditsConsumed: 0;
  providerCalls: number;
  subtitleSource: "stored_text" | "existing_stt" | "none";
  voiceReused: boolean;
  musicVolume: number;
  endCardSeconds: number;
  playbackHref: string;
  editorHref: string;
};

export function readReuseMediaSettings(raw: unknown): ReuseMediaSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const reuse = (raw as { reuseMedia?: unknown }).reuseMedia;
  if (!reuse || typeof reuse !== "object") return null;
  const row = reuse as Partial<ReuseMediaSettings>;
  const imageKeys = Array.isArray(row.imageKeys) ? row.imageKeys.filter((key) => typeof key === "string") : [];
  if (imageKeys.length === 0) return null;
  return {
    imageKeys,
    voiceKey: typeof row.voiceKey === "string" ? row.voiceKey : null,
    musicKey: typeof row.musicKey === "string" ? row.musicKey : null,
    subtitleText: typeof row.subtitleText === "string" ? row.subtitleText : null,
    endCardText: typeof row.endCardText === "string" ? row.endCardText : null,
    musicVolume: typeof row.musicVolume === "number" ? row.musicVolume : 0.34,
    endCardSeconds: typeof row.endCardSeconds === "number" ? row.endCardSeconds : 2,
  };
}

function assertOwnedKeys(userId: string, settings: ReuseMediaSettings): void {
  const keys = [...settings.imageKeys, settings.voiceKey, settings.musicKey].filter(
    (key): key is string => Boolean(key)
  );
  if (keys.some((key) => !productionKeyOwnedBy(userId, key))) {
    throw new Error("ASSET_NOT_OWNED");
  }
}

async function resolveOwnedUrl(userId: string, storageKey: string): Promise<string> {
  if (!productionKeyOwnedBy(userId, storageKey)) {
    throw new Error("ASSET_NOT_OWNED");
  }
  const url = await resolvePublicBlobUrlByPathname(storageKey);
  if (!url) {
    throw new Error("ASSET_UNAVAILABLE");
  }
  return url;
}

async function resolveReuseSubtitles(input: {
  userId: string;
  prompt: string;
  voiceUrl: string | null;
  subtitleText: string | null;
}): Promise<{
  entries: SubtitleTrackEntry[] | null;
  text: string | null;
  source: "stored_text" | "existing_stt" | "none";
  providerCalls: number;
}> {
  const stored = input.subtitleText?.trim() || null;
  if (stored) {
    return { entries: null, text: stored, source: "stored_text", providerCalls: 0 };
  }
  if (!reuseRequestsSubtitles(input.prompt) || !input.voiceUrl) {
    return { entries: null, text: null, source: "none", providerCalls: 0 };
  }
  const provider = selectSttProvider();
  if (provider.id !== "elevenlabs") {
    throw new Error("SUBTITLES_UNAVAILABLE");
  }
  const transcript = await provider.transcribe({
    audioUrl: input.voiceUrl,
    languageCode: "nl",
  });
  meterElevenLabsStt({
    ctx: { userId: input.userId, feature: "voice_transcribe" },
    status: "completed",
    providerId: provider.id,
    durationSeconds: transcript.durationSeconds,
    modelId: transcript.modelId,
  });
  const entries = buildSubtitleEntriesFromTranscriptWords(transcript.words);
  if (entries.length === 0 && transcript.text.trim()) {
    entries.push({
      start: 0,
      end: Math.max(0.5, transcript.durationSeconds),
      text: transcript.text.trim(),
    });
  }
  if (entries.length === 0) {
    throw new Error("SUBTITLES_MISSING");
  }
  return {
    entries,
    text: entries.map((entry) => entry.text).join(" "),
    source: "existing_stt",
    providerCalls: 1,
  };
}

export async function executeReuseMediaProduction(input: {
  userId: string;
  prompt: string;
  projectId?: string | null;
  settings: ReuseMediaSettings;
}): Promise<ReuseMediaProductionResult> {
  assertOwnedKeys(input.userId, input.settings);
  const existing = input.projectId
    ? await prisma.animationProject.findFirst({
        where: { id: input.projectId, ownerId: input.userId },
        include: { exports: { orderBy: { createdAt: "desc" } } },
      })
    : null;
  if (input.projectId && !existing) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  const videoKey = (key: string) => /\.(mp4|mov|webm|m4v)$/i.test(key);
  const photoKeys = input.settings.imageKeys.filter((key) => !videoKey(key));
  const clipKeys = input.settings.imageKeys.filter((key) => videoKey(key));
  if (photoKeys.length > 0 && clipKeys.length > 0) {
    throw new Error("MIXED_VISUALS");
  }
  const imageUrls: string[] = [];
  for (const key of photoKeys) {
    imageUrls.push(await resolveOwnedUrl(input.userId, key));
  }
  const clipUrls: string[] = [];
  for (const key of clipKeys) {
    clipUrls.push(await resolveOwnedUrl(input.userId, key));
  }
  const voiceUrl = input.settings.voiceKey
    ? await resolveOwnedUrl(input.userId, input.settings.voiceKey)
    : null;
  const musicUrl = input.settings.musicKey
    ? await resolveOwnedUrl(input.userId, input.settings.musicKey)
    : null;
  const spoken = await resolveReuseSubtitles({
    userId: input.userId,
    prompt: input.prompt,
    voiceUrl,
    subtitleText: input.settings.subtitleText,
  });
  const settings: ReuseMediaSettings = {
    ...input.settings,
    subtitleText: spoken.text ?? input.settings.subtitleText,
  };
  const { timeline } = buildReuseMediaTimeline({
    imageCount: Math.max(imageUrls.length, clipUrls.length, 1),
    voiceUrl,
    musicUrl,
    subtitleText: settings.subtitleText,
    subtitleEntries: spoken.entries,
    endCardText: settings.endCardText,
    musicVolume: settings.musicVolume,
    endCardSeconds: settings.endCardSeconds,
  });

  const workDir = path.join(os.tmpdir(), `hc-reuse-${randomUUID()}`);
  await mkdir(workDir, { recursive: true });
  try {
    const slideshowPath = path.join(workDir, "slideshow.mp4");
    if (clipUrls.length > 0) {
      const ffmpeg = await resolveFfmpegForTextOverlay();
      const listPath = path.join(workDir, "clips.txt");
      const lines = clipUrls.map((url, index) => {
        const dest = path.join(workDir, `clip-${index}.mp4`);
        return { url, dest };
      });
      for (const row of lines) {
        const response = await fetch(row.url);
        if (!response.ok) throw new Error("ASSET_UNAVAILABLE");
        await writeFile(row.dest, Buffer.from(await response.arrayBuffer()));
      }
      await writeFile(
        listPath,
        lines.map((row) => `file '${row.dest.replace(/'/g, "'\\''")}'`).join("\n")
      );
      const concat = await runFfmpegCapture(
        ffmpeg,
        ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", slideshowPath],
        { timeoutMs: 180_000 }
      );
      if (concat.code !== 0) throw new Error("CLIP_CONCAT_FAILED");
    } else {
      const slideDuration = timeline.durationSeconds / imageUrls.length;
      await renderSlideshowVideo({
        imageUrls,
        slideDurationSec: slideDuration,
        workDir: path.join(workDir, "slides"),
        outputPath: slideshowPath,
      });
    }
    const mixed = await applySharedTimelineToMergedVideo({
      mergedVideoPath: slideshowPath,
      workDir: path.join(workDir, "timeline"),
      timeline,
      width: PORTRAIT_W,
      height: PORTRAIT_H,
      musicVolume: settings.musicVolume,
    });
    if ((voiceUrl || musicUrl) && !mixed.audioMixed) {
      throw new Error("AUDIO_MIX_FAILED");
    }
    if (settings.subtitleText && !mixed.subtitleBurned) {
      throw new Error("SUBTITLES_MISSING");
    }
    if (settings.endCardText && !mixed.endCardBurned) {
      throw new Error("END_CARD_FAILED");
    }
    const bytes = await readFile(mixed.outputVideoPath);
    const previousExportUrl =
      existing?.exports.find((row) => row.status === "completed" && row.outputVideoUrl)?.outputVideoUrl ??
      null;
    const version = (existing?.exports.length ?? 0) + 1;
    const handoff = {
      reuseMedia: settings,
      providerCalls: spoken.providerCalls,
      creditsConsumed: 0,
      subtitleSource: spoken.source,
    } satisfies Record<string, unknown>;
    const project = existing
      ? await prisma.animationProject.update({
          where: { id: existing.id },
          data: {
            status: "rendering",
            aspectRatio: "9:16",
            userPrompt: input.prompt.slice(0, 2000),
          },
        })
      : await prisma.animationProject.create({
          data: {
            ownerId: input.userId,
            title: "Bestaande media",
            status: "rendering",
            projectType: "instant_premium",
            aspectRatio: "9:16",
            estimatedCredits: 0,
            userPrompt: input.prompt.slice(0, 2000),
          },
        });
    if (!existing) {
      await prisma.animationImage.createMany({
        data: input.settings.imageKeys.map((key, index) => ({
            projectId: project.id,
            order: index,
            fileName: path.basename(key),
            storageKey: key,
            previewUrl: imageUrls[index] ?? clipUrls[index] ?? null,
          })),
      });
    }
    const storageKey = `studio/${input.userId}/reuse-media/${project.id}/${Date.now()}-v${version}.mp4`;
    const uploaded = await persistQuotaCheckedBlob(input.userId, {
      pathname: storageKey,
      body: bytes,
      contentType: "video/mp4",
      allowOverwrite: false,
      context: {
        projectId: project.id,
        uploadTarget: storageKey,
        provider: "existing-media",
      },
    });
    const exported = await prisma.animationExport.create({
      data: {
        projectId: project.id,
        status: "completed",
        provider: "existing-media",
        outputVideoUrl: uploaded.url,
        progress: 100,
      },
    });
    await prisma.animationProject.update({
      where: { id: project.id },
      data: {
        status: "completed",
        instantOutputDurationSeconds: Math.round(timeline.durationSeconds),
        instantPreviousFinalVideoUrl: previousExportUrl,
        instantFinalRebuildCount: existing ? { increment: 1 } : 0,
        studioHandoffJson: handoff as Prisma.InputJsonValue,
      },
    });
    const savedId = { projectId: project.id, exportId: exported.id };

    return {
      ok: true,
      projectId: savedId.projectId,
      exportId: savedId.exportId,
      exportUrl: uploaded.url,
      storageKey: uploaded.pathname,
      version,
      previousExportUrl,
      creditsConsumed: 0,
      providerCalls: spoken.providerCalls,
      subtitleSource: spoken.source,
      voiceReused: Boolean(settings.voiceKey),
      musicVolume: settings.musicVolume,
      endCardSeconds: settings.endCardSeconds,
      playbackHref: `/videos/${savedId.projectId}`,
      editorHref: `/videos/${savedId.projectId}/edit-version`,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export function applyReuseAdjustment(
  settings: ReuseMediaSettings,
  adjustment: ReuseMediaAdjustment
): ReuseMediaSettings {
  return {
    ...settings,
    musicVolume: adjustment.musicVolume,
    endCardSeconds: adjustment.endCardSeconds,
  };
}
