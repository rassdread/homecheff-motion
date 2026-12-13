/**
 * Puts the finished motion and lipsync files into one picture, then the shared mix.
 * Holds are frozen frames, not black cuts. The concat is re-encoded so Vidu and SadTalker can sit together.
 * No provider call.
 */

import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildComedyProductionQuote, type GenerativeQuoteLine } from "@/lib/studio-generative-chat";
import {
  assembleComedyMontage,
  buildComedySharedTimeline,
  COMEDY_PICTURE_ORDER,
  type FinishedGenerativeMedia,
} from "@/lib/studio-generative-montage";
import { applySharedTimelineToMergedVideo } from "@/server/instant-premium/apply-shared-timeline";
import { probeVideoSegment } from "@/server/instant-premium/segment-transition";
import { resolveFfmpegForTextOverlay, runFfmpegCapture } from "@/lib/video-ffmpeg-capability";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";

const PORTRAIT_W = 1080;
const PORTRAIT_H = 1920;

export type ComedyStepRecord = {
  status: "done" | "running" | "failed";
  audioUrl?: string;
  videoUrl?: string;
  durationSeconds?: number;
  hc: number;
  providerUsd?: number;
  providerJobId?: string;
  unitsCharged?: number;
  providerStarted?: boolean;
  startedAt?: number;
  error?: string;
};

export type ComedyRunState = {
  quoteId: string;
  maxHc: number;
  spentHc: number;
  providerUsd: number;
  steps: Record<string, ComedyStepRecord>;
  musicVolume: number;
  endCardSeconds: number;
  prompt: string;
  exportUrl?: string;
  playbackHref?: string;
  editorHref?: string;
  version?: number;
  plates?: { garden?: string; basket?: string; cheff?: string };
  /** Extra stills, outside the 990 HC comedy ceiling. */
  stillHc?: number;
};

export function readComedyRunState(value: unknown): ComedyRunState | null {
  if (!value || typeof value !== "object") return null;
  const row = (value as { generativeComedy?: unknown }).generativeComedy;
  if (!row || typeof row !== "object") return null;
  const state = row as ComedyRunState;
  if (!state.quoteId || !state.steps) return null;
  return state;
}

async function materialize(source: string, dest: string): Promise<void> {
  if (source.startsWith("http")) {
    const response = await fetch(source);
    if (!response.ok) throw new Error("ASSET_UNAVAILABLE");
    await writeFile(dest, Buffer.from(await response.arrayBuffer()));
    return;
  }
  await copyFile(source, dest);
}

/**
 * Vidu clips can have no audio. ffmpeg 5.1 concat fails when only some inputs have a stream.
 * filter_complex plus atrim=0:600 ignores -shortest on ffmpeg 5.1 and leaves a 600s silent bed.
 * Map the silent input directly so -shortest ends with the picture.
 */
async function ensureStereoPicture(ffmpeg: string, source: string, dest: string): Promise<void> {
  const result = await runFfmpegCapture(
    ffmpeg,
    [
      "-y",
      "-i",
      source,
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=44100:cl=stereo",
      "-vf",
      `scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=decrease,pad=${PORTRAIT_W}:${PORTRAIT_H}:(ow-iw)/2:(oh-ih)/2,fps=30`,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-shortest",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ar",
      "44100",
      "-ac",
      "2",
      dest,
    ],
    { timeoutMs: 120_000 }
  );
  if (result.code !== 0) throw new Error("PICTURE_AUDIO_NORMALIZE_FAILED");
}

/** ffmpeg 5.1 input -sseof plus one image frame encodes 0 bytes. Seek after -i, and write a numbered frame. */
async function writeHoldFrame(input: {
  ffmpeg: string;
  source: string;
  pattern: string;
  frame: string;
  seekSeconds?: number;
}): Promise<{ ok: true } | { ok: false; detail: string }> {
  await rm(input.frame, { force: true });
  const args = ["-y", "-i", input.source];
  if (input.seekSeconds !== undefined && input.seekSeconds > 0) {
    args.push("-ss", input.seekSeconds.toFixed(3));
  }
  args.push("-frames:v", "1", "-f", "image2", input.pattern);
  const grabbed = await runFfmpegCapture(input.ffmpeg, args, { timeoutMs: 60_000 });
  let frameBytes = 0;
  try {
    frameBytes = (await stat(input.frame)).size;
  } catch {
    frameBytes = 0;
  }
  if (grabbed.code === 0 && frameBytes >= 32) return { ok: true };
  const detail = (grabbed.output || grabbed.spawnError || "").replace(/\s+/g, " ").slice(-160);
  return { ok: false, detail };
}

async function freezeFrame(input: {
  ffmpeg: string;
  source: string;
  at: "start" | "end";
  seconds: number;
  dest: string;
  workDir: string;
}): Promise<void> {
  const stem = path.basename(input.dest, path.extname(input.dest));
  const frame = path.join(input.workDir, `${stem}-001.png`);
  const pattern = path.join(input.workDir, `${stem}-%03d.png`);
  const seeks: Array<number | undefined> = [undefined];
  if (input.at === "end") {
    const probed = await probeVideoSegment(input.source);
    const duration = probed?.durationSec ?? 0;
    if (duration > 0.08) seeks.unshift(duration - 0.08);
  }
  let detail = "";
  let wrote = false;
  for (const seekSeconds of seeks) {
    const result = await writeHoldFrame({
      ffmpeg: input.ffmpeg,
      source: input.source,
      pattern,
      frame,
      seekSeconds,
    });
    if (result.ok) {
      wrote = true;
      break;
    }
    detail = result.detail;
  }
  if (!wrote) throw new Error(detail ? `HOLD_FRAME_FAILED ${detail}` : "HOLD_FRAME_FAILED");
  const seconds = input.seconds.toFixed(3);
  const clip = await runFfmpegCapture(
    input.ffmpeg,
    [
      "-y",
      "-loop",
      "1",
      "-framerate",
      "30",
      "-t",
      seconds,
      "-i",
      frame,
      "-f",
      "lavfi",
      "-t",
      seconds,
      "-i",
      "anullsrc=r=44100:cl=stereo",
      "-vf",
      `scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=decrease,pad=${PORTRAIT_W}:${PORTRAIT_H}:(ow-iw)/2:(oh-ih)/2,fps=30`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      input.dest,
    ],
    { timeoutMs: 60_000 }
  );
  if (clip.code !== 0) {
    const detail = (clip.output || clip.spawnError || "").replace(/\s+/g, " ").slice(-160);
    throw new Error(detail ? `HOLD_CLIP_FAILED ${detail}` : "HOLD_CLIP_FAILED");
  }
}

export async function renderComedyMontageFile(input: {
  lines: GenerativeQuoteLine[];
  results: Record<string, FinishedGenerativeMedia>;
  spokenByVoiceId: Record<string, string>;
  endCardText: string;
  endCardSeconds: number;
  musicVolume: number;
  workDir?: string;
}): Promise<{ outputPath: string; durationSeconds: number; workDir: string }> {
  const workDir = input.workDir ?? path.join(os.tmpdir(), `hc-comedy-${randomUUID()}`);
  await mkdir(workDir, { recursive: true });
  const ffmpeg = await resolveFfmpegForTextOverlay();
  for (const shot of COMEDY_PICTURE_ORDER) {
    const url = input.results[shot.id]?.videoUrl;
    if (!url) throw new Error(`PICTURE_MISSING:${shot.id}`);
    const dest = path.join(workDir, `${shot.id}.mp4`);
    const normalized = path.join(workDir, `${shot.id}.norm.mp4`);
    await materialize(url, dest);
    await ensureStereoPicture(ffmpeg, dest, normalized);
    const probed = await probeVideoSegment(normalized);
    if (!probed || probed.durationSec <= 0) throw new Error(`PICTURE_UNREADABLE:${shot.id}`);
    input.results[shot.id] = {
      ...input.results[shot.id],
      videoUrl: normalized,
      durationSeconds: probed.durationSec,
    };
  }
  const plan = assembleComedyMontage({ lines: input.lines, results: input.results });
  if (plan.unusedPricedIds.length > 0) {
    throw new Error(`PRICED_RESULT_UNUSED:${plan.unusedPricedIds.join(",")}`);
  }
  const files: string[] = [];
  for (const segment of plan.picture) {
    if (segment.role === "hold") {
      const previous = files.at(-1);
      if (!previous) throw new Error("HOLD_WITHOUT_PICTURE");
      const dest = path.join(workDir, `${segment.id}.mp4`);
      await freezeFrame({
        ffmpeg,
        source: previous,
        at: "end",
        seconds: segment.durationSeconds,
        dest,
        workDir,
      });
      files.push(dest);
      continue;
    }
    if (!segment.videoUrl) throw new Error(`PICTURE_MISSING:${segment.id}`);
    files.push(segment.videoUrl);
  }
  const listPath = path.join(workDir, "pictures.txt");
  await writeFile(listPath, files.map((file) => `file '${file.replace(/'/g, "'\\''")}'`).join("\n"));
  const storyPath = path.join(workDir, "story.mp4");
  const concat = await runFfmpegCapture(
    ffmpeg,
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      listPath,
      "-vf",
      `scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=decrease,pad=${PORTRAIT_W}:${PORTRAIT_H}:(ow-iw)/2:(oh-ih)/2,fps=30`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ar",
      "44100",
      "-ac",
      "2",
      storyPath,
    ],
    { timeoutMs: 180_000 }
  );
  if (concat.code !== 0) throw new Error("PICTURE_CONCAT_FAILED");
  const story = await probeVideoSegment(storyPath);
  if (!story) throw new Error("PICTURE_CONCAT_FAILED");
  const withCardPath = path.join(workDir, "story-with-card.mp4");
  const padded = await runFfmpegCapture(
    ffmpeg,
    [
      "-y",
      "-i",
      storyPath,
      "-vf",
      `tpad=stop_mode=clone:stop_duration=${Math.max(0.5, input.endCardSeconds).toFixed(3)}`,
      "-af",
      `apad=pad_dur=${Math.max(0.5, input.endCardSeconds).toFixed(3)}`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      withCardPath,
    ],
    { timeoutMs: 180_000 }
  );
  if (padded.code !== 0) throw new Error("END_CARD_PAD_FAILED");
  const timeline = buildComedySharedTimeline({
    plan,
    spokenByVoiceId: input.spokenByVoiceId,
    endCardText: input.endCardText,
    endCardSeconds: input.endCardSeconds,
  });
  const mixed = await applySharedTimelineToMergedVideo({
    mergedVideoPath: withCardPath,
    workDir: path.join(workDir, "timeline"),
    timeline,
    width: PORTRAIT_W,
    height: PORTRAIT_H,
    musicVolume: input.musicVolume,
  });
  if (!mixed.audioMixed) {
    throw new Error(`AUDIO_MIX_FAILED: ${(mixed.warnings[0] ?? "").slice(0, 280)}`);
  }
  if (timeline.subtitle.length > 0 && !mixed.subtitleBurned) throw new Error("SUBTITLES_MISSING");
  if (timeline.endCard.length > 0 && !mixed.endCardBurned) throw new Error("END_CARD_FAILED");
  const probed = await probeVideoSegment(mixed.outputVideoPath);
  return {
    outputPath: mixed.outputVideoPath,
    durationSeconds: probed?.durationSec ?? timeline.durationSeconds,
    workDir,
  };
}

export async function registerComedyExport(input: {
  userId: string;
  projectId: string;
  prompt: string;
  videoPath: string;
  durationSeconds: number;
  spentHc: number;
  handoff: Record<string, unknown>;
}): Promise<{ exportUrl: string; version: number; playbackHref: string; editorHref: string }> {
  const existing = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    include: {
      exports: { orderBy: { createdAt: "asc" }, select: { outputVideoUrl: true, status: true } },
    },
  });
  if (!existing) throw new Error("PROJECT_NOT_FOUND");
  const previousExportUrl =
    [...existing.exports].reverse().find((row) => row.status === "completed" && row.outputVideoUrl)?.outputVideoUrl ??
    null;
  const version = existing.exports.length + 1;
  const bytes = await readFile(input.videoPath);
  const storageKey = `studio/${input.userId}/comedy/${input.projectId}/${Date.now()}-v${version}.mp4`;
  const uploaded = await persistQuotaCheckedBlob(input.userId, {
    pathname: storageKey,
    body: bytes,
    contentType: "video/mp4",
    allowOverwrite: false,
    context: {
      projectId: input.projectId,
      uploadTarget: storageKey,
      provider: "generative-comedy",
    },
  });
  await prisma.animationExport.create({
    data: {
      projectId: input.projectId,
      status: "completed",
      provider: "generative-comedy",
      outputVideoUrl: uploaded.url,
      progress: 100,
    },
  });
  await prisma.animationProject.update({
    where: { id: input.projectId },
    data: {
      status: "completed",
      userPrompt: input.prompt.slice(0, 2000),
      estimatedCredits: input.spentHc,
      instantOutputDurationSeconds: Math.round(input.durationSeconds),
      instantPreviousFinalVideoUrl: previousExportUrl,
      instantFinalRebuildCount: version > 1 ? { increment: 1 } : 0,
      studioHandoffJson: input.handoff as Prisma.InputJsonValue,
    },
  });
  return {
    exportUrl: uploaded.url,
    version,
    playbackHref: `/videos/${input.projectId}`,
    editorHref: `/videos/${input.projectId}/edit-version`,
  };
}

export async function removeMontageWorkDir(workDir: string): Promise<void> {
  await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
}

export async function finishComedyMontage(input: {
  userId: string;
  projectId: string;
}): Promise<{ exportUrl: string; version: number; playbackHref: string; editorHref: string; durationSeconds: number }> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: { studioHandoffJson: true },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const state = readComedyRunState(project.studioHandoffJson);
  if (!state) throw new Error("COMEDY_STATE_MISSING");
  const quote = buildComedyProductionQuote("nl");
  const results: Record<string, FinishedGenerativeMedia> = {};
  for (const [id, step] of Object.entries(state.steps)) {
    if (step.status !== "done") continue;
    results[id] = {
      audioUrl: step.audioUrl,
      videoUrl: step.videoUrl,
      durationSeconds: step.durationSeconds,
    };
  }
  const spokenByVoiceId = Object.fromEntries(
    quote.lines
      .filter((line) => line.action === "voice_generation" && line.spokenText)
      .map((line) => [line.id, line.spokenText as string])
  );
  const rendered = await renderComedyMontageFile({
    lines: quote.lines,
    results,
    spokenByVoiceId,
    endCardText: quote.endCard,
    endCardSeconds: state.endCardSeconds,
    musicVolume: state.musicVolume,
  });
  try {
    const saved = await registerComedyExport({
      userId: input.userId,
      projectId: input.projectId,
      prompt: state.prompt,
      videoPath: rendered.outputPath,
      durationSeconds: rendered.durationSeconds,
      spentHc: state.spentHc,
      handoff: {
        generativeComedy: {
          ...state,
          exportUrl: "pending",
        },
      },
    });
    const next: ComedyRunState = {
      ...state,
      exportUrl: saved.exportUrl,
      playbackHref: saved.playbackHref,
      editorHref: saved.editorHref,
      version: saved.version,
    };
    await prisma.animationProject.update({
      where: { id: input.projectId },
      data: { studioHandoffJson: { generativeComedy: next } as Prisma.InputJsonValue },
    });
    return { ...saved, durationSeconds: rendered.durationSeconds };
  } finally {
    await removeMontageWorkDir(rendered.workDir);
  }
}
