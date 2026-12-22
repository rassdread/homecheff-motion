/**
 * Puts the finished motion and lipsync files into one picture, then the shared mix.
 * Holds are frozen frames, not black cuts. The concat is re-encoded so Vidu and SadTalker can sit together.
 * No provider call.
 */

import { spawn } from "node:child_process";
import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildComedyProductionQuote, type GenerativeQuoteLine } from "@/lib/studio-generative-chat";
import {
  assembleComedyMontage,
  audibleMusicEndSeconds,
  buildComedySharedTimeline,
  COMEDY_PICTURE_ORDER,
  type FinishedGenerativeMedia,
} from "@/lib/studio-generative-montage";
import { applySharedTimelineToMergedVideo } from "@/server/instant-premium/apply-shared-timeline";
import { probeVideoSegment } from "@/server/instant-premium/segment-transition";
import { getResolvedFfprobePathSync } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { resolveFfmpegForTextOverlay, runFfmpegCapture } from "@/lib/video-ffmpeg-capability";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import { selectBestStillFrame } from "@/lib/studio-still-frame-qc";
import sharp from "sharp";

const PORTRAIT_W = 1080;
const PORTRAIT_H = 1920;

/**
 * One AAC frame at 44.1 kHz is 1024/44100 ≈ 0.023s. One 30fps frame is 0.033s.
 * Two of each is 0.113s. A silent bed of 600s is not rounding.
 */
export const COMEDY_STREAM_SLACK_SECONDS = 0.12;

/**
 * Concat joins, the end-card pad, and the subtitle re-encode can each add one frame.
 * Ten joins at 30fps are about 0.33s. Half a second still rejects a doubled end card or a 600s bed.
 */
export const COMEDY_EXPORT_SLACK_SECONDS = 0.5;

export type MediaDurations = { video: number | null; audio: number | null; format: number | null };

function probeJson(binary: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(stdout) : reject(new Error(`probe ${code ?? 1}`))));
  });
}

function finiteDuration(value: string | undefined): number | null {
  const parsed = Number.parseFloat(value ?? "");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Video length comes from the video stream, or from its frame count.
 * The container duration is reported separately and is never used as the clip length:
 * ffmpeg 5.1 can stretch that number to a 600s silent bed.
 */
export async function probeMediaDurations(file: string): Promise<MediaDurations | null> {
  try {
    const stdout = await probeJson(getResolvedFfprobePathSync(), [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,duration,nb_frames,r_frame_rate",
      "-show_entries",
      "format=duration",
      "-of",
      "json",
      file,
    ]);
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ codec_type?: string; duration?: string; nb_frames?: string; r_frame_rate?: string }>;
      format?: { duration?: string };
    };
    const videoStream = parsed.streams?.find((row) => row.codec_type === "video");
    const audioStream = parsed.streams?.find((row) => row.codec_type === "audio");
    let video = finiteDuration(videoStream?.duration);
    if (video == null && videoStream) {
      const frames = Number.parseFloat(videoStream.nb_frames ?? "");
      const [num, den] = (videoStream.r_frame_rate ?? "").split("/").map((part) => Number.parseInt(part, 10));
      const fps = Number.isFinite(num) && Number.isFinite(den) && den > 0 ? num / den : 0;
      if (Number.isFinite(frames) && frames > 0 && fps > 0) video = frames / fps;
    }
    return {
      video,
      audio: finiteDuration(audioStream?.duration),
      format: finiteDuration(parsed.format?.duration),
    };
  } catch {
    return null;
  }
}

export function assertPictureAudioBounded(
  id: string,
  streams: { video: number; audio: number; format: number }
): void {
  if (
    streams.audio > streams.video + COMEDY_STREAM_SLACK_SECONDS ||
    streams.format > streams.video + COMEDY_STREAM_SLACK_SECONDS
  ) {
    throw new Error(
      `PICTURE_AUDIO_TOO_LONG:${id} video=${streams.video.toFixed(3)} audio=${streams.audio.toFixed(3)} format=${streams.format.toFixed(3)}`
    );
  }
}

export function assertHoldDuration(id: string, expectedSeconds: number, actualSeconds: number): void {
  if (Math.abs(actualSeconds - expectedSeconds) > COMEDY_STREAM_SLACK_SECONDS) {
    throw new Error(
      `HOLD_DURATION_MISMATCH:${id} expected=${expectedSeconds.toFixed(3)} actual=${actualSeconds.toFixed(3)}`
    );
  }
}

/** Probe the normalized file and refuse a silent bed that outlasts the picture. */
export async function rejectUnboundedPicture(file: string, id: string): Promise<number> {
  const streams = await probeMediaDurations(file);
  if (!streams?.video || !streams.audio || !streams.format) throw new Error(`PICTURE_UNREADABLE:${id}`);
  assertPictureAudioBounded(id, { video: streams.video, audio: streams.audio, format: streams.format });
  return streams.video;
}

export function assertExportDuration(input: {
  video: number;
  audio: number;
  format: number;
  timeline: number;
}): void {
  if (
    Math.abs(input.video - input.timeline) > COMEDY_EXPORT_SLACK_SECONDS ||
    input.audio > input.video + COMEDY_STREAM_SLACK_SECONDS ||
    input.format > input.video + COMEDY_STREAM_SLACK_SECONDS
  ) {
    throw new Error(
      `EXPORT_DURATION_MISMATCH video=${input.video.toFixed(3)} audio=${input.audio.toFixed(3)} format=${input.format.toFixed(3)} timeline=${input.timeline.toFixed(3)}`
    );
  }
}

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
  /** Last unpaid montage failure. It does not block a retry and it is not an export. */
  montageDiagnostic?: ComedyMontageDiagnostic;
  /** Set when an unpaid montage has started and cleared when it finishes or fails. */
  montageStartedAt?: string;
  /** Version already stored when that montage started. A higher version means it finished. */
  montageBaselineVersion?: number;
  /** Subtitle text and timing, kept even when a clean export does not burn them. */
  subtitleCues?: Array<{ text: string; startSeconds: number; durationSeconds: number }>;
};

export type ComedyMontageDiagnostic = {
  at: string;
  code: string;
  registeredCompleted: false;
};

/** Keeps paid steps, HC, plates, and any earlier export. Records why this attempt did not complete. */
export function comedyStateAfterMontageFailure(
  state: ComedyRunState,
  code: string,
  at: string
): ComedyRunState {
  const next: ComedyRunState = {
    ...state,
    montageDiagnostic: {
      at,
      code: code.slice(0, 500),
      registeredCompleted: false,
    },
  };
  delete next.montageStartedAt;
  delete next.montageBaselineVersion;
  return next;
}

export function readComedyRunState(value: unknown): ComedyRunState | null {
  if (!value || typeof value !== "object") return null;
  const row = (value as { generativeComedy?: unknown }).generativeComedy;
  if (!row || typeof row !== "object") return null;
  const state = row as ComedyRunState;
  if (!state.quoteId || !state.steps) return null;
  return state;
}

async function decodeMonoSamples(ffmpeg: string, source: string): Promise<Int16Array> {
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      ffmpeg,
      ["-hide_banner", "-loglevel", "error", "-i", source, "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    child.stdout.on("data", (chunk) => chunks.push(chunk as Buffer));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("MUSIC_DECODE_FAILED"))));
  });
  const buf = Buffer.concat(chunks);
  return new Int16Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 2));
}

/**
 * The stored bed keeps a silent tail after the bars. The mixer loops the whole file,
 * so that tail becomes a mute on the next pass. The trimmed file is the same recording.
 */
async function musicBedForLoop(ffmpeg: string, source: string, dest: string): Promise<string> {
  const samples = await decodeMonoSamples(ffmpeg, source);
  const full = samples.length / 16000;
  const audible = audibleMusicEndSeconds(samples, 16000);
  if (!(full - audible > 0.35)) return source;
  const end = Math.max(0.5, audible);
  const fade = Math.min(0.12, end / 4);
  const trimmed = await runFfmpegCapture(
    ffmpeg,
    [
      "-y",
      "-i",
      source,
      "-af",
      `atrim=0:${end.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.04,afade=t=out:st=${(end - fade).toFixed(3)}:d=${fade.toFixed(3)}`,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      dest,
    ],
    { timeoutMs: 60_000 }
  );
  if (trimmed.code !== 0) throw new Error("MUSIC_TAIL_TRIM_FAILED");
  return dest;
}

async function materialize(source: string, dest: string): Promise<void> {
  if (source.startsWith("http")) {
    const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
    const response = await downloadStudioMedia(source);
    if (!response.ok) throw new Error("ASSET_UNAVAILABLE");
    await writeFile(dest, Buffer.from(await response.arrayBuffer()));
    return;
  }
  await copyFile(source, dest);
}

/**
 * Vidu clips can have no audio. ffmpeg 5.1 concat fails when only some inputs have a stream.
 * -shortest does not cut an infinite silent input to the picture, on 5.1 or on later builds.
 * The silent track is limited to the video-stream duration. The container duration is not used,
 * because a bad audio bed can make that number 600 seconds.
 */
async function ensureStereoPicture(ffmpeg: string, source: string, dest: string): Promise<void> {
  const sourceDuration = await probeMediaDurations(source);
  const videoDuration = sourceDuration?.video ?? 0;
  if (!(videoDuration > 0)) throw new Error("PICTURE_UNREADABLE");
  const seconds = videoDuration.toFixed(3);
  const result = await runFfmpegCapture(
    ffmpeg,
    [
      "-y",
      "-i",
      source,
      "-f",
      "lavfi",
      "-t",
      seconds,
      "-i",
      "anullsrc=r=44100:cl=stereo",
      "-vf",
      `scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=decrease,pad=${PORTRAIT_W}:${PORTRAIT_H}:(ow-iw)/2:(oh-ih)/2,fps=30`,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-t",
      seconds,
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

async function stillBlurScore(file: string): Promise<number> {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const i = y * width + x;
      const lap = (data[i - 1] ?? 0) + (data[i + 1] ?? 0) + (data[i - width] ?? 0) + (data[i + width] ?? 0) - 4 * (data[i] ?? 0);
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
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
    if (duration > 0.08) {
      for (const offset of [0.08, 0.16, 0.24, 0.32, 0.4]) {
        if (duration > offset) seeks.push(duration - offset);
      }
    }
  }
  let detail = "";
  let wrote = false;
  const nearby: Array<{ timeSeconds: number; blurScore: number; path: string }> = [];
  for (const seekSeconds of seeks) {
    const candidateStem = `${stem}-cand-${String(seekSeconds ?? 0).replace(".", "_")}`;
    const candidate = path.join(input.workDir, `${candidateStem}-001.png`);
    const candidatePattern = path.join(input.workDir, `${candidateStem}-%03d.png`);
    const result = await writeHoldFrame({
      ffmpeg: input.ffmpeg,
      source: input.source,
      pattern: candidatePattern,
      frame: candidate,
      seekSeconds,
    });
    if (!result.ok) {
      detail = result.detail;
      continue;
    }
    wrote = true;
    nearby.push({
      timeSeconds: seekSeconds ?? 0,
      blurScore: await stillBlurScore(candidate),
      path: candidate,
    });
  }
  if (!wrote) throw new Error(detail ? `HOLD_FRAME_FAILED ${detail}` : "HOLD_FRAME_FAILED");
  const ranked = [...nearby].sort((left, right) => right.blurScore - left.blurScore);
  const selection = selectBestStillFrame(nearby.map((item) => ({
    timeSeconds: item.timeSeconds,
    blurScore: item.blurScore,
    motionBlur: item.blurScore < 40,
  })));
  const chosen = ranked[0];
  if (chosen) await copyFile(chosen.path, frame);
  void selection;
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
  /** Second pass of the same picture and audio, without burned subtitles. */
  includeClean?: boolean;
}): Promise<{
  outputPath: string;
  durationSeconds: number;
  workDir: string;
  cleanPath?: string;
  subtitleCues?: Array<{ text: string; startSeconds: number; durationSeconds: number }>;
}> {
  const workDir = input.workDir ?? path.join(os.tmpdir(), `hc-comedy-${randomUUID()}`);
  await mkdir(workDir, { recursive: true });
  try {
  return await renderComedyMontageInDir(input, workDir);
  } catch (error) {
    await removeMontageWorkDir(workDir);
    throw error;
  }
}

async function renderComedyMontageInDir(
  input: {
    lines: GenerativeQuoteLine[];
    results: Record<string, FinishedGenerativeMedia>;
    spokenByVoiceId: Record<string, string>;
    endCardText: string;
    endCardSeconds: number;
    musicVolume: number;
    includeClean?: boolean;
  },
  workDir: string
): Promise<{
  outputPath: string;
  durationSeconds: number;
  workDir: string;
  cleanPath?: string;
  subtitleCues?: Array<{ text: string; startSeconds: number; durationSeconds: number }>;
}> {
  const ffmpeg = await resolveFfmpegForTextOverlay();
  for (const shot of COMEDY_PICTURE_ORDER) {
    const url = input.results[shot.id]?.videoUrl;
    if (!url) throw new Error(`PICTURE_MISSING:${shot.id}`);
    const dest = path.join(workDir, `${shot.id}.mp4`);
    const normalized = path.join(workDir, `${shot.id}.norm.mp4`);
    await materialize(url, dest);
    try {
      await ensureStereoPicture(ffmpeg, dest, normalized);
    } catch (error) {
      if (error instanceof Error && error.message === "PICTURE_UNREADABLE") {
        throw new Error(`PICTURE_UNREADABLE:${shot.id}`);
      }
      throw error;
    }
    const videoDuration = await rejectUnboundedPicture(normalized, shot.id);
    input.results[shot.id] = {
      ...input.results[shot.id],
      videoUrl: normalized,
      durationSeconds: videoDuration,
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
      const hold = await probeMediaDurations(dest);
      if (!hold?.video || !hold.audio || !hold.format) throw new Error(`HOLD_UNREADABLE:${segment.id}`);
      assertHoldDuration(segment.id, segment.durationSeconds, hold.video);
      assertPictureAudioBounded(segment.id, { video: hold.video, audio: hold.audio, format: hold.format });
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
  const musicBed = timeline.music.find((cue) => cue.label !== "stop" && cue.assetUrl);
  if (musicBed?.assetUrl) {
    musicBed.assetUrl = await musicBedForLoop(
      ffmpeg,
      musicBed.assetUrl,
      path.join(workDir, "music-without-silent-tail.m4a")
    );
  }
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
  const probed = await probeMediaDurations(mixed.outputVideoPath);
  if (!probed?.video || !probed.audio || !probed.format) throw new Error("EXPORT_UNREADABLE");
  assertExportDuration({
    video: probed.video,
    audio: probed.audio,
    format: probed.format,
    timeline: timeline.durationSeconds,
  });
  const subtitleCues = timeline.subtitle.map((cue) => ({
    text: cue.label,
    startSeconds: cue.startSeconds,
    durationSeconds: cue.durationSeconds,
  }));
  let cleanPath: string | undefined;
  if (input.includeClean && timeline.subtitle.length > 0) {
    const clean = await applySharedTimelineToMergedVideo({
      mergedVideoPath: withCardPath,
      workDir: path.join(workDir, "timeline-clean"),
      timeline,
      width: PORTRAIT_W,
      height: PORTRAIT_H,
      musicVolume: input.musicVolume,
      skipSubtitles: true,
    });
    if (clean.audioMixed && clean.endCardBurned && !clean.subtitleBurned) {
      cleanPath = clean.outputVideoPath;
    }
  }
  return {
    outputPath: mixed.outputVideoPath,
    durationSeconds: probed.video,
    workDir,
    cleanPath,
    subtitleCues,
  };
}

export async function registerComedyExport(input: {
  userId: string;
  projectId: string;
  prompt: string;
  videoPath: string;
  cleanVideoPath?: string;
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
  let cleanVideoUrl: string | undefined;
  if (input.cleanVideoPath) {
    const cleanBytes = await readFile(input.cleanVideoPath);
    const cleanKey = `studio/${input.userId}/comedy/${input.projectId}/${Date.now()}-v${version}-clean.mp4`;
    const cleanUpload = await persistQuotaCheckedBlob(input.userId, {
      pathname: cleanKey,
      body: cleanBytes,
      contentType: "video/mp4",
      allowOverwrite: false,
      context: {
        projectId: input.projectId,
        uploadTarget: cleanKey,
        provider: "generative-comedy",
      },
    });
    cleanVideoUrl = cleanUpload.url;
  }
  await prisma.animationProject.update({
    where: { id: input.projectId },
    data: {
      status: "completed",
      userPrompt: input.prompt.slice(0, 2000),
      estimatedCredits: input.spentHc,
      instantOutputDurationSeconds: Math.round(input.durationSeconds),
      instantPreviousFinalVideoUrl: previousExportUrl,
      instantFinalRebuildCount: version > 1 ? { increment: 1 } : 0,
      ...(cleanVideoUrl ? { instantCleanFinalVideoUrl: cleanVideoUrl } : {}),
      studioHandoffJson: input.handoff as Prisma.InputJsonValue,
    },
  });
  const { syncCompletedExportsAsRenderVersions } = await import(
    "@/server/instant-premium/render-version-service"
  );
  await syncCompletedExportsAsRenderVersions(input.projectId);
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
  let rendered: {
    outputPath: string;
    durationSeconds: number;
    workDir: string;
    cleanPath?: string;
    subtitleCues?: Array<{ text: string; startSeconds: number; durationSeconds: number }>;
  };
  try {
    rendered = await renderComedyMontageFile({
      lines: quote.lines,
      results,
      spokenByVoiceId,
      endCardText: quote.endCard,
      endCardSeconds: state.endCardSeconds,
      musicVolume: state.musicVolume,
      includeClean: true,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MONTAGE_FAILED";
    const next = comedyStateAfterMontageFailure(state, code, new Date().toISOString());
    const previous = project.studioHandoffJson;
    const base =
      previous && typeof previous === "object" && !Array.isArray(previous)
        ? (previous as Record<string, unknown>)
        : {};
    await prisma.animationProject
      .update({
        where: { id: input.projectId },
        data: { studioHandoffJson: { ...base, generativeComedy: next } as Prisma.InputJsonValue },
      })
      .catch(() => undefined);
    throw error;
  }
  try {
    const kept: ComedyRunState = { ...state };
    delete kept.montageDiagnostic;
    delete kept.montageStartedAt;
    delete kept.montageBaselineVersion;
    const saved = await registerComedyExport({
      userId: input.userId,
      projectId: input.projectId,
      prompt: state.prompt,
      videoPath: rendered.outputPath,
      cleanVideoPath: rendered.cleanPath,
      durationSeconds: rendered.durationSeconds,
      spentHc: state.spentHc,
      handoff: {
        generativeComedy: {
          ...kept,
          exportUrl: "pending",
        },
      },
    });
    const next: ComedyRunState = {
      ...kept,
      exportUrl: saved.exportUrl,
      playbackHref: saved.playbackHref,
      editorHref: saved.editorHref,
      version: saved.version,
      subtitleCues: rendered.subtitleCues,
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
