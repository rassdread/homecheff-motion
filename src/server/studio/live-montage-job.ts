/**
 * Assemble a live customer production with FFmpeg.
 * Runs on the Render worker in production, and locally when FFmpeg is present.
 * TikTok music is never mixed into the downloadable master.
 */

import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { prisma } from "@/lib/prisma";
import { uploadPublicBlob } from "@/lib/vercel-blob-config";
import type { LiveShot } from "@/lib/studio-live-shot-plan";

export type LiveShotState = LiveShot & {
  plateUrl?: string;
  speechUrl?: string;
  speechSeconds?: number;
  motionTaskId?: string;
  motionUrl?: string;
  lipsyncTaskId?: string;
  lipsyncUrl?: string;
};

export type LiveProviderLog = {
  provider: string;
  model: string;
  purpose: string;
  shotId: string;
  estimatedUsd: number | null;
  actualUsd: number | null;
  result: string;
  reused: boolean;
};

export type LiveProductionState = {
  status: "generating" | "completed" | "failed";
  quoteHash: string;
  title: string;
  messages: string[];
  mode: "owner" | "customer";
  chargeHc: false | true;
  hcReserved: number;
  hcConsumed: number;
  shots: LiveShotState[];
  cursor: number;
  providers: LiveProviderLog[];
  masterUrl?: string;
  brandedUrl?: string;
  posterUrl?: string;
  audioMasterUrl?: string;
  srtUrl?: string;
  srt?: string;
  error?: string;
  startedAt: string;
  durationSeconds?: number;
};

export function readLiveProductionState(raw: unknown): LiveProductionState | null {
  if (!raw || typeof raw !== "object") return null;
  const state = (raw as { liveProduction?: LiveProductionState }).liveProduction;
  return state?.quoteHash ? state : null;
}

export async function saveLiveProductionState(projectId: string, state: LiveProductionState, extra?: Record<string, unknown>) {
  const project = await prisma.animationProject.findUnique({ where: { id: projectId }, select: { studioHandoffJson: true } });
  const current = project?.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
    ? project.studioHandoffJson as Record<string, unknown>
    : {};
  await prisma.animationProject.update({
    where: { id: projectId },
    data: {
      status: state.status === "completed" ? "completed" : state.status === "failed" ? "failed" : "generating",
      studioHandoffJson: {
        ...current,
        ...extra,
        liveProduction: state,
        liveMasterUrl: state.masterUrl ?? current.liveMasterUrl,
        importedPosterUrl: state.posterUrl ?? current.importedPosterUrl,
      } as Prisma.InputJsonValue,
    },
  });
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  return Buffer.from(await res.arrayBuffer());
}

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFMPEG_TIMEOUT"));
    }, 120_000);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout = `${stdout}${chunk.toString("utf8")}`.slice(-4000);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout || stderr);
      else reject(new Error(stderr || "FFMPEG_FAILED"));
    });
  });
}

async function probeSeconds(ffprobePath: string, file: string): Promise<number> {
  const output = await run(ffprobePath, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const value = Number.parseFloat(output.trim());
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function stamp(seconds: number): string {
  const whole = Math.floor(seconds);
  const ms = Math.round((seconds - whole) * 1000);
  const h = String(Math.floor(whole / 3600)).padStart(2, "0");
  const m = String(Math.floor((whole % 3600) / 60)).padStart(2, "0");
  const s = String(whole % 60).padStart(2, "0");
  return `${h}:${m}:${s},${String(ms).padStart(3, "0")}`;
}

export function adaptLiveShotDurations(shots: LiveShotState[]): LiveShotState[] {
  const next = shots.map((shot) => ({ ...shot }));
  for (const shot of next) {
    if (shot.speechSeconds && shot.speechSeconds > shot.seconds) {
      shot.seconds = Math.min(16, Math.ceil(shot.speechSeconds * 10) / 10);
    }
  }
  const emma = next.find((shot) => shot.speaker === "Emma" && shot.speechSeconds);
  if (emma?.speechSeconds) {
    const commercial = next.filter((shot) => shot.offScreen);
    const available = commercial.reduce((total, shot) => total + shot.seconds, 0);
    if (available + 0.05 < emma.speechSeconds && commercial.length > 0) {
      const last = commercial[commercial.length - 1]!;
      last.seconds = Math.min(16, last.seconds + (emma.speechSeconds - available));
    }
  }
  return next;
}

async function montage(state: LiveProductionState, dir: string): Promise<{ master: string; branded: string; poster: string; audio: string; srt: string; durationSeconds: number }> {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  for (const shot of state.shots) {
    if (!shot.speechUrl) continue;
    const audio = path.join(dir, `${shot.id}-probe.mp3`);
    await writeFile(audio, await download(shot.speechUrl));
    if (bins.ffprobeExists) shot.speechSeconds = await probeSeconds(bins.ffprobePath, audio);
  }
  const shots = adaptLiveShotDurations(state.shots);
  const clips: string[] = [];
  let cursor = 0;
  const srt: string[] = [];
  for (const [index, shot] of shots.entries()) {
    const sourceUrl = shot.lipsyncUrl || shot.motionUrl;
    if (!sourceUrl) throw new Error("SHOT_MEDIA_MISSING");
    const clip = path.join(dir, `${shot.id}.mp4`);
    await writeFile(clip, await download(sourceUrl));
    const trimmed = path.join(dir, `${shot.id}-trim.mp4`);
    const audio = shot.speechUrl ? path.join(dir, `${shot.id}.mp3`) : null;
    if (audio && shot.speechUrl) await writeFile(audio, await download(shot.speechUrl));
    const duration = shot.seconds;
    const args = ["-y", "-i", clip];
    if (audio) args.push("-i", audio);
    else args.push("-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo");
    args.push("-t", String(duration), "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,fps=24,setsar=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", trimmed);
    await run(bins.ffmpegPath, args);
    clips.push(trimmed);
    if (shot.subtitle) {
      srt.push(`${index + 1}\n${stamp(cursor)} --> ${stamp(cursor + duration)}\n${shot.subtitle}\n`);
    }
    cursor += duration;
  }
  const list = path.join(dir, "concat.txt");
  await writeFile(list, clips.map((file) => `file '${file}'`).join("\n"));
  const master = path.join(dir, "master.mp4");
  await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", master]);
  const branded = path.join(dir, "branded.mp4");
  await run(bins.ffmpegPath, ["-y", "-i", master, "-vf", "drawtext=text='Gemaakt met HomeCheff Studio':x=36:y=48:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.35", "-c:a", "copy", branded]);
  const poster = path.join(dir, "cover.jpg");
  await run(bins.ffmpegPath, ["-y", "-ss", "1", "-i", master, "-frames:v", "1", "-q:v", "3", poster]);
  const audio = path.join(dir, "audio-master.m4a");
  await run(bins.ffmpegPath, ["-y", "-i", master, "-vn", "-c:a", "aac", audio]);
  return { master, branded, poster, audio, srt: srt.join("\n"), durationSeconds: cursor };
}

export async function finishLiveMontage(input: { userId: string; projectId: string }): Promise<LiveProductionState> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: { id: true, ownerId: true, studioHandoffJson: true, renderVersions: { select: { id: true, renderVersionNumber: true } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const state = readLiveProductionState(project.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  if (state.status === "completed" && state.masterUrl) return state;
  const dir = await mkdtemp(path.join(tmpdir(), "hc-live-"));
  const files = await montage(state, dir);
  const master = await uploadPublicBlob({
    pathname: `studio/${project.ownerId}/live/${project.id}/master.mp4`,
    body: await readFile(files.master),
    contentType: "video/mp4",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-master", provider: "vercel_blob" },
  });
  const branded = await uploadPublicBlob({
    pathname: `studio/${project.ownerId}/live/${project.id}/branded.mp4`,
    body: await readFile(files.branded),
    contentType: "video/mp4",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-branded", provider: "vercel_blob" },
  });
  const poster = await uploadPublicBlob({
    pathname: `studio/${project.ownerId}/live/${project.id}/cover.jpg`,
    body: await readFile(files.poster),
    contentType: "image/jpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-poster", provider: "vercel_blob" },
  });
  const audio = await uploadPublicBlob({
    pathname: `studio/${project.ownerId}/live/${project.id}/audio-master.m4a`,
    body: await readFile(files.audio),
    contentType: "audio/mp4",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-audio", provider: "vercel_blob" },
  });
  const srt = await uploadPublicBlob({
    pathname: `studio/${project.ownerId}/live/${project.id}/dialogue.srt`,
    body: files.srt,
    contentType: "application/x-subrip",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-srt", provider: "vercel_blob" },
  });
  const next: LiveProductionState = {
    ...state,
    status: "completed",
    shots: adaptLiveShotDurations(state.shots),
    masterUrl: master.url,
    brandedUrl: branded.url,
    posterUrl: poster.url,
    audioMasterUrl: audio.url,
    srtUrl: srt.url,
    srt: files.srt,
    durationSeconds: files.durationSeconds,
  };
  if (!project.renderVersions.some((row) => row.renderVersionNumber === 1)) {
    await prisma.projectRenderVersion.create({
      data: {
        projectId: project.id,
        renderVersionNumber: 1,
        kind: "initial",
        status: "completed",
        sourceImageSetId: project.id,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1`,
        cleanVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1&clean=1`,
        promptSnapshot: { live: true, quoteHash: state.quoteHash },
        storyboardSnapshot: { title: state.title, shots: state.shots.map((shot) => shot.id) },
        settingsSnapshot: { liveMasterUrl: master.url, brandedUrl: branded.url, importedMasterUrl: master.url, durationSeconds: files.durationSeconds },
        versionNote: "Live klantproductie",
        completedAt: new Date(),
      },
    });
  }
  await saveLiveProductionState(project.id, next, {
    importedMasterUrl: master.url,
    importedPosterUrl: poster.url,
    liveMasterUrl: master.url,
  });
  return next;
}
