/**
 * Assemble a live customer production with FFmpeg.
 * Runs on the Render worker in production, and locally when FFmpeg is present.
 * TikTok music is never mixed into the downloadable master.
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { selectBestStillFrame } from "@/lib/studio-still-frame-qc";
import { tmpdir } from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { prisma } from "@/lib/prisma";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { isLiveLocalMediaUrl, persistLiveProductionBytes, readLiveLocalMedia } from "@/server/studio/live-local-media";
import { assembleLiveDialogue } from "@/server/studio/live-dialogue-job";
import { planLiveShots, type LiveShot } from "@/lib/studio-live-shot-plan";
import { cueStartSeconds, type EventSfxCue } from "@/lib/studio-event-sfx";
import { defaultAudioLayers, RECOMMENDED_PREVIEW_BALANCE, type AudioLayerState } from "@/lib/studio-audio-layers";
import { STUDIO_MIX_SAMPLE_RATE, commercialChangeRestartsMusic, dialogueChangeMovesMusicPlayhead } from "@/lib/studio-audio-timeline";
import { generateElevenLabsMusic, generateElevenLabsSfx } from "@/lib/elevenlabs-music-sfx";
import { paidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { liveTimelineEditSummary, parseLiveTimelineEdit, planLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { enterPaidActor } from "@/lib/studio-paid-actor";
import { whooshFfmpegFilter, whooshSampleFilter, whooshSampleName } from "@/lib/studio-live-whoosh";
import { footstepFfmpegFilter, footstepSampleFilter, footstepSampleName, shoeFromCueLabel } from "@/lib/studio-live-footstep";
import { musicRightsFor } from "@/lib/studio-music-rights";
import { liveProductionWantsNewMusic, musicReuseDecision, musicWishFromMessages, productionMusicPrompt, type MusicIntent } from "@/lib/studio-music-intent";
import { fase511MusicAllows, estimatedMusicUsd, readFase511MusicLedger } from "@/lib/studio-fase511-music-budget";
import { musicExtendFilter, planStandaloneMusicExtension } from "@/lib/studio-live-music-extend";
import { parseSilenceDetect, unexpectedSilences } from "@/lib/studio-live-silence";
import { hideSubtitleOnEndCard } from "@/lib/studio-live-series-finish";
import type { SelectedMusic } from "@/lib/studio-selected-music";
import { liveSubtitleAss, liveSubtitleSrt, liveSubtitleVtt, planLiveSubtitleCues, type LiveSubtitleCue } from "@/lib/studio-live-subtitles";
import { defaultCommercialCards, planLiveOverlays } from "@/lib/studio-live-overlays";
import { commercialDrawtextStyle, isOfficialHomeCheffSeriesTitle } from "@/lib/studio-official-series-outro";
import { officialFollowCtaOverlayPath, seriesFollowCtaDrawtext, seriesFollowCtaPlan } from "@/lib/studio-series-follow-cta";
import { countWindowOverlaps, commercialCardsFromPlan, commercialVoiceoversFromPlan, planSequentialFinish, sequenceCommercialTakes } from "@/lib/studio-live-commercial-sequence";
import { overlappingWindowQc } from "@/lib/studio-live-finish-qc";
import { defaultLiveDeliveryRequest, liveDeliveryComplete, liveDeliveryMissing } from "@/lib/studio-live-delivery-gate";
import { customerDeliveryAllowed, finalExportQc } from "@/lib/studio-live-qc";
import { measuredExportPeak, verifyLiveExport } from "@/lib/studio-live-export-verification";
import { applyCaptionCorrection, existingCaptionCues, liveCaptionRenderArgs, type LiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { liveMontageTimelineSnapshot, ownedMontageCaptionCues, parseOwnedMontageSource, restoreOwnedVersionTimeline, withOwnedMontageCaptionCorrection, type OWNED_MONTAGE_FORMAT } from "@/lib/studio-owned-montage";
import { applyEditorCaptionChanges, planEditorTimeline, prepareEditorTimeline, type EditorChange, type EditorWork } from "@/lib/studio-production-editor";
import { isCommercialSpeaker } from "@/lib/studio-homecheff-brand-voice";
import { access } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolveInternalQcFlags } from "@/lib/studio-production-status";
import { cleanupJobTempDir } from "@/lib/studio-job-temp-storage";

export type LiveShotState = LiveShot & {
  plateUrl?: string;
  plateApproved?: boolean;
  endPlateUrl?: string;
  endPlateApproved?: boolean;
  speechUrl?: string;
  speechSeconds?: number;
  voiceId?: string;
  motionTaskId?: string;
  motionUrl?: string;
  lipsyncTaskId?: string;
  lipsyncUrl?: string;
  plateNeutralized?: boolean;
  fragmentAssetId?: string;
  speechTurnUrls?: string[];
  speechTurnSeconds?: number[];
  speechTurnVoiceIds?: string[];
  lipsyncTurnIndex?: number;
  lipsyncTurnUrls?: string[];
  lipsyncSegmentUrl?: string;
  embeddedAudio?: boolean;
  captionCues?: LiveSubtitleCue[];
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
  status: "generating" | "animating" | "awaiting_first_approval" | "awaiting_final_approval" | "completed" | "failed" | "needs_review";
  quoteHash: string;
  title: string;
  messages: string[];
  selectedCharacterIds?: string[];
  mode: "owner" | "customer";
  chargeHc: false | true;
  hcReserved: number;
  hcConsumed: number;
  hcReservationId?: string;
  hcSettled?: boolean;
  customerQuoteHc?: number;
  approvedMaxHc?: number;
  customerQuoteNote?: string;
  shots: LiveShotState[];
  cursor: number;
  providers: LiveProviderLog[];
  masterUrl?: string;
  brandedUrl?: string;
  posterUrl?: string;
  audioMasterUrl?: string;
  srtUrl?: string;
  vttUrl?: string;
  subtitledUrl?: string;
  qcNeedsReview?: boolean;
  qcRecords?: import("@/lib/studio-live-qc-record").LiveQcRecord[];
  dialogueStemUrl?: string;
  commercialStemUrl?: string;
  sfxStemUrl?: string;
  standaloneUrl?: string;
  fullUrl?: string;
  tiktokUrl?: string;
  endCard?: boolean;
  followCta?: boolean;
  followCtaText?: string;
  commercialText?: boolean;
  sfxCues?: EventSfxCue[];
  captionOnlyRevision?: boolean;
  localEndCardSeconds?: number;
  localEndCardText?: string;
  seriesIdentity?: unknown;
  styleEdit?: { subtitleScale?: number; logoCorner?: "top-left" | "top-right"; holdBrandLonger?: boolean };
  audioLayers?: AudioLayerState;
  music?: SelectedMusic | null;
  standaloneMusicUrl?: string;
  musicIntent?: MusicIntent;
  musicFingerprint?: string;
  requestedMusicFingerprint?: string;
  ownerId?: string;
  projectId?: string;
  srt?: string;
  error?: string;
  startedAt: string;
  durationSeconds?: number;
  exportMeasurements?: import("@/lib/studio-local-montage-status").LocalMontageMeasurements;
  ownedMontage?: typeof OWNED_MONTAGE_FORMAT;
  firstApproval?: { approvedAt: string; version: number; quoteHash: string } | null;
  finalApproval?: { approvedAt: string; version: number; quoteHash: string } | null;
  savedForLater?: boolean;
  previewVersion?: number;
  internalQcPassed?: boolean;
  previewKind?: "storyboard" | "final";
  musicVolumeAdjusted?: boolean;
  changeRequests?: string[];
  regenFreedom?: {
    mode: "review_myself" | "smart_repair" | "auto_repair" | "extended_qc" | "custom";
    maxAttemptsPerScene: number;
    maxExtraHc: number;
    autoLocalRepair: boolean;
    paidRepairNeedsApproval: boolean;
  };
  repairHcReserved?: number;
  repairHcCaptured?: number;
  repairAttemptsProject?: number;
  fase575cBaselineUsd?: number;
};

export function readLiveProductionState(raw: unknown): LiveProductionState | null {
  if (!raw || typeof raw !== "object") return null;
  const state = (raw as { liveProduction?: LiveProductionState }).liveProduction;
  if (!state?.quoteHash) return null;
  if (state.internalQcPassed === true && state.qcNeedsReview === true) {
    return { ...state, internalQcPassed: false, qcNeedsReview: true };
  }
  return state;
}

export async function failLiveMontage(input: { userId: string; projectId: string; error: string }) {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) return;
  if (state.status === "completed" || state.status === "awaiting_first_approval" || state.status === "awaiting_final_approval" || state.status === "needs_review") return;
  await saveLiveProductionState(input.projectId, { ...state, status: "failed", error: input.error });
}

export async function saveLiveProductionState(projectId: string, state: LiveProductionState, extra?: Record<string, unknown>) {
  const project = await prisma.animationProject.findUnique({ where: { id: projectId }, select: { studioHandoffJson: true } });
  const current = project?.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
    ? project.studioHandoffJson as Record<string, unknown>
    : {};
  await prisma.animationProject.update({
    where: { id: projectId },
    data: {
      status: state.status === "completed" ? "completed" : state.status === "failed" ? "failed" : state.status === "needs_review" ? "needs_review" : state.status === "awaiting_first_approval" || state.status === "awaiting_final_approval" ? state.status : "generating",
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
  if (isLiveLocalMediaUrl(url)) return (await readLiveLocalMedia(url)).bytes;
  if (url.startsWith("/studio/")) return readFile(path.join(process.cwd(), "public", url));
  if (url.startsWith("/") || url.startsWith("file:")) {
    return readFile(url.replace(/^file:\/\//, ""));
  }
  const { isSafeRemoteMediaUrl } = await import("@/lib/studio-media-classification");
  if (!isSafeRemoteMediaUrl(url)) throw new Error("MEDIA_DOWNLOAD_FAILED");
  const res = await downloadStudioMedia(url);
  if (!res.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  return Buffer.from(await res.arrayBuffer());
}

function run(command: string, args: string[], combineOutput = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFMPEG_TIMEOUT"));
    }, 300_000);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout = `${stdout}${chunk.toString("utf8")}`.slice(-4000);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(combineOutput ? `${stdout}\n${stderr}` : stdout || stderr);
      else reject(new Error(stderr || "FFMPEG_FAILED"));
    });
  });
}

async function probeSeconds(ffprobePath: string, file: string): Promise<number> {
  const output = await run(ffprobePath, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const value = Number.parseFloat(output.trim());
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function escapeDrawtext(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/:/g, "\\:").replace(/\n/g, " ");
}

async function firstExisting(paths: string[]): Promise<string | null> {
  for (const candidate of paths) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* next */
    }
  }
  return null;
}

function settingsRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
}

function stringUrl(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function cueUploadCandidates(stemUrl: string | undefined, cueId: string): string[] {
  if (!stemUrl || !/^https?:\/\//.test(stemUrl)) return [];
  const prefixMatch = stemUrl.match(/\/((?:v|lv)\d+[a-z]?-)sfx-stem\.m4a(?:$|\?)/);
  const prefix = prefixMatch?.[1] ?? "";
  const base = stemUrl.replace(/[^/]+$/, "");
  return [`${base}${prefix}${cueId}.mp3`, `${base}${prefix}${cueId}.wav`];
}

async function restoreUploadedSfxCueUrls(state: LiveProductionState, cues: EventSfxCue[]): Promise<void> {
  for (const cue of cues) {
    if (cue.family === "footstep" || cue.family === "whoosh") continue;
    if (cue.url && (/^https?:\/\//.test(cue.url) || existsSync(cue.url))) continue;
    for (const candidate of cueUploadCandidates(state.sfxStemUrl, cue.id)) {
      try {
        const res = await downloadStudioMedia(candidate, 15_000);
        if (!res.ok) continue;
        cue.url = candidate;
        const stored = state.sfxCues?.find((item) => item.id === cue.id);
        if (stored) stored.url = candidate;
        break;
      } catch {
        /* try the next uploaded cue name */
      }
    }
  }
}

function unusedExportPrefix(versionNumber: number, existingUrls: string[]): string {
  const taken = (prefix: string) => existingUrls.some((url) => url.includes(`/${prefix}`));
  const preferred = versionNumber > 1 ? `v${versionNumber}-` : "";
  if (!preferred || !taken(preferred)) return preferred || `lv${versionNumber}-`;
  for (const suffix of ["b", "c", "d", "e"]) {
    const next = `v${versionNumber}${suffix}-`;
    if (!taken(next)) return next;
  }
  return `lv${versionNumber}-${Date.now()}-`;
}

export function snapShotSecondsToFrames(seconds: number, fps = 24): number {
  const frames = Math.max(1, Math.round(seconds * fps));
  return frames / fps;
}

export function adaptLiveShotDurations(shots: LiveShotState[], options?: { preserveExactSeconds?: boolean; ownedMontage?: boolean }): LiveShotState[] {
  const next = shots.map((shot) => {
    const spoken = shot.speechSeconds && shot.speechSeconds > 0 ? Math.ceil(shot.speechSeconds) : 0;
    const emmaOverlay = shot.speaker === "Emma";
    if (options?.preserveExactSeconds) {
      return { ...shot, seconds: Math.min(options.ownedMontage ? 120 : 16, Math.max(1 / 24, snapShotSecondsToFrames(shot.seconds))) };
    }
    return { ...shot, seconds: Math.min(16, Math.max(1, Math.round(shot.seconds), emmaOverlay ? 0 : spoken)) };
  });
  const emma = next.find((shot) => shot.speaker === "Emma" && shot.speechSeconds);
  if (emma?.speechSeconds) {
    const emmaIndex = next.findIndex((shot) => shot.id === emma.id);
    const commercial = next.filter((shot, index) => shot.offScreen && index >= emmaIndex);
    const available = commercial.reduce((total, shot) => total + shot.seconds, 0);
    if (available + 0.05 < emma.speechSeconds && commercial.length > 0) {
      const last = commercial[commercial.length - 1]!;
      last.seconds = Math.min(16, Math.ceil(last.seconds + (emma.speechSeconds - available)));
    }
  }
  return next;
}

async function renderTimedClip(input: {
  ffmpegPath: string;
  ffprobePath: string;
  videoPath: string;
  motionPath: string | null;
  audioPath: string | null;
  embeddedAudio?: boolean;
  containPicture?: boolean;
  duration: number;
  outputPath: string;
}): Promise<void> {
  const sourceSeconds = input.ffprobePath ? await probeSeconds(input.ffprobePath, input.videoPath) : 0;
  const motionSeconds = input.motionPath && input.ffprobePath ? await probeSeconds(input.ffprobePath, input.motionPath) : 0;
  const useMotionTail = Boolean(input.motionPath) && sourceSeconds > 0 && sourceSeconds + 0.08 < input.duration && motionSeconds > sourceSeconds + 0.08;
  const filledSeconds = useMotionTail ? Math.min(input.duration, motionSeconds) : sourceSeconds;
  const slow = filledSeconds > 0 && filledSeconds + 0.08 < input.duration ? input.duration / filledSeconds : 1;
  const args = ["-y", "-i", input.videoPath];
  if (useMotionTail && input.motionPath) args.push("-i", input.motionPath);
  if (input.audioPath) args.push("-i", input.audioPath);
  else if (!input.embeddedAudio) args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
  const audioIndex = input.embeddedAudio && !input.audioPath ? 0 : useMotionTail ? 2 : 1;
  const scale = input.containPicture
    ? "scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1"
    : "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,setsar=1";
  const videoFilter = useMotionTail
    ? `[0:v]${scale},trim=duration=${sourceSeconds},setpts=PTS-STARTPTS[v0];[1:v]${scale},trim=start=${sourceSeconds}:duration=${Math.max(0.04, input.duration - sourceSeconds)},setpts=PTS-STARTPTS[v1];[v0][v1]concat=n=2:v=1:a=0,trim=duration=${input.duration},setpts=PTS-STARTPTS[vsrc]`
    : `[0:v]${scale},trim=duration=${Math.max(sourceSeconds, 0.04)},setpts=PTS-STARTPTS[vsrc]`;
  const timed = slow > 1.01
    ? `[vsrc]setpts=${slow.toFixed(4)}*PTS,fps=24,trim=duration=${input.duration},setpts=PTS-STARTPTS[v]`
    : `[vsrc]fps=24,tpad=stop_mode=clone:stop_duration=0.12,trim=duration=${input.duration},setpts=PTS-STARTPTS[v]`;
  args.push(
    "-filter_complex",
    `${videoFilter};${timed};[${audioIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${input.duration},asetpts=PTS-STARTPTS[a]`,
    "-map", "[v]",
    "-map", "[a]",
    "-t", String(input.duration),
    "-r", "24",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-c:a", "pcm_s16le",
    "-ar", "48000",
    "-ac", "2",
    input.outputPath,
  );
  await run(input.ffmpegPath, args);
}

async function concatTimedClips(input: {
  ffmpegPath: string;
  clips: string[];
  durations: number[];
  outputPath: string;
  limitToTimeline?: boolean;
}): Promise<void> {
  if (!input.clips.length || input.clips.length !== input.durations.length) throw new Error("CONCAT_CLIP_MISMATCH");
  const args = ["-y"];
  for (const clip of input.clips) args.push("-i", clip);
  const filters = input.clips.map((_, index) => {
    const duration = input.durations[index]!.toFixed(6);
    return `[${index}:v]trim=duration=${duration},setpts=PTS-STARTPTS,fps=24,setsar=1[v${index}];[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`;
  });
  const joined = input.clips.map((_, index) => `[v${index}][a${index}]`).join("");
  filters.push(`${joined}concat=n=${input.clips.length}:v=1:a=1[v][a]`);
  args.push(
    "-filter_complex", filters.join(";"),
    "-map", "[v]",
    "-map", "[a]",
    ...(input.limitToTimeline ? ["-frames:v", String(Math.round(input.durations.reduce((sum, duration) => sum + duration, 0) * 24))] : []),
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-ar", "48000",
    "-ac", "2",
    "-muxdelay", "0",
    "-muxpreload", "0",
    "-avoid_negative_ts", "make_zero",
    input.outputPath,
  );
  await run(input.ffmpegPath, args);
}

async function stillToClip(ffmpegPath: string, imagePath: string, outputPath: string, duration: number): Promise<void> {
  const probe = await run(ffmpegPath.replace(/ffmpeg([^/]*)$/, "ffprobe$1"), [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", imagePath,
  ]).catch(() => "");
  const [width, height] = probe.trim().split(",").map((value) => Number(value));
  const landscape = width > 0 && height > 0 && width / height > 1.2;
  const filter = landscape
    ? `scale=-2:1920,crop=1080:1920:x='(in_w-1080)*t/${Math.max(duration, 0.1)}':y=0,fps=24,setsar=1`
    : "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,setsar=1";
  await run(ffmpegPath, [
    "-y", "-loop", "1", "-i", imagePath, "-t", String(duration),
    "-vf", filter,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", outputPath,
  ]);
}

export async function assembleLiveMontage(state: LiveProductionState, dir: string, previewKind: "storyboard" | "final" = "final", options?: { preserveExactSeconds?: boolean; reuseOnly?: boolean; sourceFiles?: ReadonlyMap<string, string>; onSourceDownload?: (ms: number) => void }): Promise<{
  master: string;
  branded: string;
  poster: string;
  audio: string;
  subtitled: string;
  dialogueStem: string;
  commercialStem: string;
  sfxStem: string;
  standalone: string;
  full: string;
  srt: string;
  vtt: string;
  durationSeconds: number;
  sfxCues: EventSfxCue[];
  standaloneMusicUrl?: string;
  subtitleCues: LiveSubtitleCue[];
  endCard: boolean;
  endCardSeconds: number;
  shots: LiveShotState[];
  audioLayers: AudioLayerState;
  commercialText: boolean;
  textOverlapCount: number;
  voiceOverlapCount: number;
  unexpectedSilenceCount: number;
  commercialCards?: ReturnType<typeof commercialCardsFromPlan>;
}> {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  // Job-local only. Share transport, not authorization or data across owners.
  const cachedFiles = new Map(options?.sourceFiles);
  const isOwnedSource = (url: string) => Boolean(state.ownedMontage && parseOwnedMontageSource(url));
  const stageFile = async (url: string, file: string) => {
    const staged = cachedFiles.get(url);
    if (staged) {
      if (staged !== file) await copyFile(staged, file);
    } else {
      const sourceStarted = performance.now();
      const bytes = isOwnedSource(url) && state.ownerId
        ? await (await import("@/server/studio/owned-montage-job")).readPinnedMontageSource(state.ownerId, url)
        : await download(url);
      options?.onSourceDownload?.(performance.now() - sourceStarted);
      await writeFile(file, bytes);
      cachedFiles.set(url, file);
    }
  };
  for (const shot of state.shots) {
    if (!shot.speechUrl) continue;
    const audio = path.join(dir, `${shot.id}-probe.mp3`);
    await stageFile(shot.speechUrl, audio);
    if (bins.ffprobeExists) shot.speechSeconds = await probeSeconds(bins.ffprobePath, audio);
  }
  const planned = state.quoteHash.startsWith("products-") ? state : planLiveShots({ messages: state.messages, title: state.title });
  const sameBoard = planned.shots.length === state.shots.length && planned.shots.every((shot, index) => shot.id === state.shots[index]?.id);
  const plannedSeconds = new Map(planned.shots.map((shot) => [shot.id, shot.seconds]));
  const restored = state.shots.map((shot) => ({ ...shot, seconds: options?.preserveExactSeconds ? shot.seconds : sameBoard ? (plannedSeconds.get(shot.id) ?? shot.seconds) : shot.seconds }));
  const shots = adaptLiveShotDurations(restored, { preserveExactSeconds: options?.preserveExactSeconds, ownedMontage: Boolean(state.ownedMontage) });
  const episode3Finish = /dennenboom|episode 3|aflevering 3/i.test(state.title);
  if (episode3Finish) {
    const emmaShots = shots.filter((shot) => shot.speaker === "Emma" && shot.speechSeconds);
    if (emmaShots.length >= 1) {
      let walk = 0;
      let emmaStart: number | null = null;
      for (const shot of shots) {
        if (emmaStart == null && shot.id === emmaShots[0]?.id) emmaStart = walk;
        walk += shot.seconds;
      }
      const finish = planSequentialFinish({
        pictureSeconds: walk,
        emmaStart: emmaStart ?? 0,
        emmaSeconds: emmaShots[0]?.speechSeconds ?? 0,
        studioSeconds: emmaShots[1]?.speechSeconds ?? 4,
      });
      const last = shots[shots.length - 1];
      if (last && finish.pictureSeconds > walk + 0.04) {
        last.seconds = snapShotSecondsToFrames(last.seconds + (finish.pictureSeconds - walk));
      }
    }
  }
  const clips: string[] = [];
  const clipDurations: number[] = [];
  const dialogueClips: string[] = [];
  let cursor = 0;
  let commercialStart = 0;
  let emmaSpeech: string | null = null;
  const emmaTakes: Array<{ path: string; start: number; seconds: number; subtitle: string | null }> = [];
  let emmaSeconds = 0;
  let emmaSubtitle: string | null = null;
  for (const shot of shots) {
    const sourceUrl = shot.lipsyncUrl || shot.motionUrl || (previewKind === "storyboard" ? shot.plateUrl : undefined);
    if (!sourceUrl) throw new Error("SHOT_MEDIA_MISSING");
    const clip = path.join(dir, `${shot.id}.mp4`);
    if (previewKind === "storyboard" && !shot.lipsyncUrl && !shot.motionUrl && shot.plateUrl) {
      const platePath = path.join(dir, `${shot.id}-plate.png`);
      await stageFile(shot.plateUrl, platePath);
      await stillToClip(bins.ffmpegPath, platePath, clip, shot.seconds);
    } else {
      await stageFile(sourceUrl, clip);
    }
    let motionPath: string | null = null;
    if (shot.lipsyncUrl && shot.motionUrl && shot.motionUrl !== shot.lipsyncUrl) {
      motionPath = path.join(dir, `${shot.id}-motion.mp4`);
      await stageFile(shot.motionUrl, motionPath);
    }
    const duration = shot.seconds;
    const isEmma = !state.ownedMontage && shot.speaker === "Emma" && Boolean(shot.speechUrl);
    let speechPath: string | null = null;
    if (shot.speechUrl && !isEmma) {
      speechPath = path.join(dir, `${shot.id}.mp3`);
      await stageFile(shot.speechUrl, speechPath);
    }
    if (isEmma && shot.speechUrl) {
      const takePath = path.join(dir, `emma-vo-${emmaTakes.length}.mp3`);
      await stageFile(shot.speechUrl, takePath);
      emmaTakes.push({ path: takePath, start: cursor, seconds: shot.speechSeconds || duration, subtitle: shot.subtitle });
      if (!emmaSpeech) {
        emmaSpeech = takePath;
        emmaSeconds = shot.speechSeconds || duration;
        emmaSubtitle = shot.subtitle;
        commercialStart = cursor;
      }
    }
    const trimmed = path.join(dir, `${shot.id}-trim.mov`);
    await renderTimedClip({
      ffmpegPath: bins.ffmpegPath,
      ffprobePath: bins.ffprobePath,
      videoPath: clip,
      motionPath,
      audioPath: speechPath,
      embeddedAudio: shot.embeddedAudio,
      containPicture: Boolean(state.ownedMontage),
      duration,
      outputPath: trimmed,
    });
    clips.push(trimmed);
    clipDurations.push(duration);
    const dialogueOnly = path.join(dir, `${shot.id}-dialogue.wav`);
    await run(bins.ffmpegPath, ["-y", "-i", trimmed, "-vn", "-af", `atrim=duration=${duration.toFixed(6)},asetpts=PTS-STARTPTS`, "-c:a", "pcm_s16le", dialogueOnly]);
    dialogueClips.push(dialogueOnly);
    cursor += duration;
  }
  if (emmaTakes.length > 1) {
    const sequenced = sequenceCommercialTakes(emmaTakes.map((take, index) => ({ id: `emma-${index}`, start: take.start, seconds: take.seconds })));
    sequenced.forEach((take, index) => {
      emmaTakes[index]!.start = take.start;
    });
  }
  if (episode3Finish && emmaTakes.length) {
    const finish = planSequentialFinish({
      pictureSeconds: cursor,
      emmaStart: emmaTakes[0]!.start,
      emmaSeconds: emmaTakes[0]!.seconds,
      studioSeconds: emmaTakes[1]?.seconds ?? 4,
    });
    emmaTakes[0]!.start = finish.emmaStart;
    if (emmaTakes[1]) emmaTakes[1].start = finish.studioVoStart;
  }
  const subtitleCues = state.ownedMontage ? ownedMontageCaptionCues(shots) : planLiveSubtitleCues(shots);
  const srtText = liveSubtitleSrt(subtitleCues);
  if (/\b(wietplant|cannabis)\b/i.test(srtText)) {
    throw new Error("FORBIDDEN_SUBTITLE_WORD");
  }
  const concat = path.join(dir, "concat.mp4");
  await concatTimedClips({ ffmpegPath: bins.ffmpegPath, clips, durations: clipDurations, outputPath: concat });
  const spoken = path.join(dir, "spoken.mp4");
  if (emmaTakes.length) {
    const inputs = ["-y", "-i", concat];
    const filters: string[] = [];
    emmaTakes.forEach((take, index) => {
      inputs.push("-i", take.path);
      const delayMs = Math.round(take.start * 1000);
      filters.push(`[${index + 1}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${delayMs}|${delayMs}[vo${index}]`);
    });
    const mix = emmaTakes.map((_, index) => `[vo${index}]`).join("");
    filters.push(`[0:a]${mix}amix=inputs=${emmaTakes.length + 1}:duration=first:dropout_transition=0:normalize=0[a]`);
    await run(bins.ffmpegPath, [
      ...inputs,
      "-filter_complex", filters.join(";"),
      "-map", "0:v", "-map", "[a]",
      "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2",
      "-t", String(cursor),
      spoken,
    ]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-i", concat, "-c", "copy", spoken]);
  }
  const plannedCues = ((options?.reuseOnly ? state.sfxCues : state.sfxCues?.length ? state.sfxCues : undefined)
    ?? (state.quoteHash.startsWith("products-") ? [] : planLiveShots({ messages: state.messages, title: state.title }).sfxCues) ?? []).map((cue) => ({
    ...cue,
    volume: state.ownedMontage || cue.family === "whoosh" || cue.family === "footstep" ? cue.volume : Math.max(cue.volume, cue.family === "chew" ? 2.4 : cue.family === "reggae_drumfill" ? 0.72 : /zak|bag|ritsel/i.test(cue.label) ? 3.2 : cue.pitch === "low" ? 0.74 : 0.78),
  }));
  await restoreUploadedSfxCueUrls(state, plannedCues);
  const layers = {
    ...defaultAudioLayers(plannedCues),
    ...(state.audioLayers ?? {}),
    sfxVolume: Math.max(state.audioLayers?.sfxVolume ?? 0, RECOMMENDED_PREVIEW_BALANCE.sfxVolume),
    standaloneMusicVolume: state.musicVolumeAdjusted === true
      ? (state.audioLayers?.standaloneMusicVolume ?? RECOMMENDED_PREVIEW_BALANCE.standaloneMusicVolume)
      : Math.max(state.audioLayers?.standaloneMusicVolume ?? 0, RECOMMENDED_PREVIEW_BALANCE.standaloneMusicVolume),
  };
  const resolvedCues: EventSfxCue[] = [];
  for (const cue of plannedCues) {
    const layered = layers.cues?.find((item) => item.id === cue.id);
    const url = cue.family === "footstep" || cue.family === "whoosh" ? undefined : cue.url || layered?.url;
    const reusable = Boolean(url && (/^https?:\/\//.test(url) || isOwnedSource(url) || existsSync(url)));
    if (url && reusable) {
      resolvedCues.push({ ...cue, url });
      continue;
    }
    if (cue.family === "whoosh") {
      const cuePath = path.join(dir, `${cue.id}.wav`);
      const samplePath = path.join(process.cwd(), "public/studio/sfx/cinematic", whooshSampleName());
      if (existsSync(samplePath)) {
        await run(bins.ffmpegPath, ["-y", "-i", samplePath, "-af", whooshSampleFilter(cue.pitch === "low" ? "back" : "out"), cuePath]);
      } else {
        await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", whooshFfmpegFilter(cue.pitch === "low" ? "back" : "out"), cuePath]);
      }
      resolvedCues.push({ ...cue, url: cuePath });
      continue;
    }
    if (cue.family === "footstep") {
      const cuePath = path.join(dir, `${cue.id}.wav`);
      const shoe = shoeFromCueLabel(cue.label);
      const samplePath = path.join(process.cwd(), "public/studio/sfx/footsteps", footstepSampleName({
        shoe,
        variant: Math.round(cue.offsetSeconds * 10),
        photoreal: cue.shotId.includes("reveal"),
      }));
      const sample = existsSync(samplePath) ? samplePath : null;
      if (sample) {
        await run(bins.ffmpegPath, ["-y", "-i", sample, "-af", footstepSampleFilter(shoe), cuePath]);
      } else {
        await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", footstepFfmpegFilter(shoe, Math.round(cue.offsetSeconds * 10)), cuePath]);
      }
      resolvedCues.push({ ...cue, url: cuePath });
      continue;
    }
    if (state.audioLayers && plannedCues.every((item) => item.url || layers.cues?.find((row) => row.id === item.id)?.url)) {
      throw new Error("SFX_URL_MISSING");
    }
    if (options?.reuseOnly) throw new Error("MONTAGE_REQUIRES_EXISTING_SFX");
    if (!paidLiveGenerationAllowed("sfx")) throw new Error("PAID_GENERATION_DISABLED:sfx");
    const generated = await generateElevenLabsSfx({ prompt: sfxPrompt(cue), durationSeconds: cue.durationSeconds });
    const cuePath = path.join(dir, `${cue.id}.mp3`);
    await writeFile(cuePath, generated.audioBuffer);
    resolvedCues.push({ ...cue, url: cuePath });
    if (generated.provider !== "mock") {
      const { recordCostEvent } = await import("@/server/provider-cost/provider-cost-event");
      const { COST_ACTION, COST_UNIT } = await import("@/server/provider-cost/cost-event-types");
      await recordCostEvent({
        provider: "elevenlabs",
        actionType: COST_ACTION.ELEVENLABS_SFX,
        projectId: state.projectId,
        userId: state.ownerId,
        relatedJobId: `${state.projectId ?? "live"}:${cue.id}:sfx`,
        status: "completed",
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: 0.04,
        isEstimated: true,
        skipBillingSync: true,
        metadataJson: { purpose: "live-montage-sfx", cueId: cue.id, certainty: "estimated" },
      }).catch(() => undefined);
    }
  }
  const shotStarts = new Map<string, { start: number; seconds: number; speechSeconds: number | null }>();
  let walk = 0;
  for (const shot of shots) {
    shotStarts.set(shot.id, { start: walk, seconds: shot.seconds, speechSeconds: shot.speechSeconds ?? null });
    walk += shot.seconds;
  }
  const sfxStem = path.join(dir, "sfx-stem.m4a");
  const master = path.join(dir, "master.mp4");
  const pinnedEffects = new Map<string, string>();
  for (const cue of resolvedCues) {
    if (!cue.url || (!/^https?:\/\//.test(cue.url) && !isOwnedSource(cue.url))) continue;
    if (isOwnedSource(cue.url)) pinnedEffects.set(cue.id, cue.url);
    const ext = /\.wav(?:$|\?)/i.test(cue.url) ? "wav" : "mp3";
    const localCue = path.join(dir, `${cue.id}-src.${ext}`);
    await stageFile(cue.url, localCue);
    cue.url = localCue;
  }
  if (resolvedCues.length) {
    const inputs = ["-y", "-i", spoken];
    const filters: string[] = [];
    resolvedCues.forEach((cue, index) => {
      inputs.push("-i", cue.url!);
      const timing = shotStarts.get(cue.shotId);
      const start = timing ? cueStartSeconds({ shotStart: timing.start, shotSeconds: timing.seconds, speechSeconds: timing.speechSeconds, cue }) : cue.offsetSeconds;
      const delayMs = Math.round(start * 1000);
      filters.push(`[${index + 1}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${(cue.volume * layers.sfxVolume).toFixed(3)}${cuePanFilter(cue.pan)},adelay=${delayMs}|${delayMs}[s${index}]`);
    });
    const mixInputs = resolvedCues.map((_, index) => `[s${index}]`).join("");
    filters.push(`[0:a]volume=${layers.dialogueVolume.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[dlg]`);
    filters.push(`[dlg]${mixInputs}amix=inputs=${resolvedCues.length + 1}:duration=first:dropout_transition=0:normalize=0[amixed]`);
    filters.push("[amixed]alimiter=limit=0.79:attack=3:release=40[a]");
    await run(bins.ffmpegPath, [
      ...inputs,
      "-filter_complex", filters.join(";"),
      "-map", "0:v", "-map", "[a]",
      "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2",
      "-t", String(cursor),
      master,
    ]);
    const sfxOnly = ["-y"];
    const sfxFilters: string[] = [];
    resolvedCues.forEach((cue, index) => {
      sfxOnly.push("-i", cue.url!);
      const timing = shotStarts.get(cue.shotId);
      const start = timing ? cueStartSeconds({ shotStart: timing.start, shotSeconds: timing.seconds, speechSeconds: timing.speechSeconds, cue }) : cue.offsetSeconds;
      sfxFilters.push(`[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${cue.volume.toFixed(3)}${cuePanFilter(cue.pan)},adelay=${Math.round(start * 1000)}|${Math.round(start * 1000)},apad,atrim=duration=${cursor}[s${index}]`);
    });
    sfxFilters.push(`${resolvedCues.map((_, index) => `[s${index}]`).join("")}amix=inputs=${resolvedCues.length}:duration=longest:dropout_transition=0:normalize=0[sfxraw]`);
    sfxFilters.push("[sfxraw]alimiter=limit=0.79:attack=3:release=40[sfx]");
    await run(bins.ffmpegPath, [...sfxOnly, "-filter_complex", sfxFilters.join(";"), "-map", "[sfx]", "-c:a", "aac", "-t", String(cursor), sfxStem]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-i", spoken, "-af", `volume=${layers.dialogueVolume.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11`, "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2", master]);
    await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", String(cursor), "-c:a", "aac", sfxStem]);
  }
  const standalone = path.join(dir, "standalone.mp4");
  let standaloneMusicUrl = state.standaloneMusicUrl;
  const musicSource = state.music?.source ?? "tiktok_cml";
  // A product order pays for one music generation, only after storyboard approval.
  const musicIntent = previewKind === "storyboard" && state.quoteHash.startsWith("products-") ? "REMOVE_MUSIC" : state.musicIntent ?? (liveProductionWantsNewMusic(state.messages ?? []) ? "GENERATE_NEW_MUSIC" : musicWishFromMessages(state.messages ?? []));
  const reuse = musicReuseDecision({
    intent: musicIntent,
    previousFingerprint: state.musicFingerprint ?? null,
    nextFingerprint: state.requestedMusicFingerprint ?? state.musicFingerprint ?? "",
    previousOwnerId: state.ownerId ?? null,
    nextOwnerId: state.ownerId ?? "",
    previousProjectId: state.projectId ?? null,
    nextProjectId: state.projectId ?? "",
    previousStandaloneMusicUrl: state.standaloneMusicUrl ?? null,
    rightsAllowReuse: musicIntent !== "SELECT_TIKTOK_MUSIC",
    explicitKeep: musicIntent === "KEEP_EXISTING_MUSIC",
  });
  if (!reuse.reuse) standaloneMusicUrl = undefined;
  if (musicIntent === "REMOVE_MUSIC") standaloneMusicUrl = undefined;
  const bakeIntoDownload = musicRightsFor(musicSource).bakeIntoDownloadableMp4;
  const lockedMusicUrl = standaloneMusicUrl
    || (bakeIntoDownload && musicIntent !== "GENERATE_NEW_MUSIC" ? state.music?.previewUrl ?? undefined : undefined);
  if (lockedMusicUrl) standaloneMusicUrl = lockedMusicUrl;
  if (musicIntent === "REMOVE_MUSIC" || (!standaloneMusicUrl && musicIntent !== "GENERATE_NEW_MUSIC" && !state.music?.previewUrl)) {
    await run(bins.ffmpegPath, ["-y", "-i", master, "-c", "copy", standalone]);
  } else if (!bakeIntoDownload || Boolean(standaloneMusicUrl)) {
    if (!standaloneMusicUrl) {
      if (bakeIntoDownload) throw new Error("LOCKED_MUSIC_MISSING");
      if (options?.reuseOnly) throw new Error("MONTAGE_REQUIRES_EXISTING_MUSIC");
      if (!paidLiveGenerationAllowed("music")) throw new Error("PAID_GENERATION_DISABLED:music");
      const budget = fase511MusicAllows({ rows: readFase511MusicLedger(), nextUsd: estimatedMusicUsd(Math.max(22, Math.ceil(cursor))) });
      if (!budget.allowed) throw new Error(`MUSIC_BUDGET_BLOCKED:${budget.reason}`);
      const music = await generateElevenLabsMusic({
        prompt: productionMusicPrompt(state.messages ?? [], state.music?.title),
        durationSeconds: Math.max(22, Math.ceil(cursor)),
        instrumental: true,
      });
      const musicPath = path.join(dir, "standalone-music.mp3");
      await writeFile(musicPath, music.audioBuffer);
      standaloneMusicUrl = musicPath;
      const { recordCostEvent } = await import("@/server/provider-cost/provider-cost-event");
      const { COST_ACTION, COST_UNIT } = await import("@/server/provider-cost/cost-event-types");
      await recordCostEvent({
        provider: "elevenlabs",
        actionType: COST_ACTION.ELEVENLABS_MUSIC,
        projectId: state.projectId ?? null,
        status: "completed",
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: estimatedMusicUsd(Math.max(22, Math.ceil(cursor))),
        isEstimated: true,
        skipBillingSync: true,
        metadataJson: { purpose: "live-montage-music", certainty: "estimated" },
      }).catch(() => undefined);
    }
    const needsStage = standaloneMusicUrl.startsWith("http") || isOwnedSource(standaloneMusicUrl);
    const musicInput = needsStage ? path.join(dir, "standalone-music-dl.mp3") : standaloneMusicUrl;
    if (needsStage) await stageFile(standaloneMusicUrl, musicInput);
    const sourceSeconds = await probeSeconds(bins.ffprobePath, musicInput);
    const extendPlan = planStandaloneMusicExtension({ source: "ai_generated", sourceSeconds, targetSeconds: cursor });
    const extendedMusic = path.join(dir, "standalone-music-extended.mp3");
    await run(bins.ffmpegPath, [
      "-y", "-i", musicInput,
      "-filter_complex", musicExtendFilter(extendPlan),
      "-map", "[out]",
      "-c:a", "libmp3lame", "-ar", "48000", "-ac", "2",
      extendedMusic,
    ]);
    const holeLog = await run(bins.ffmpegPath, ["-i", extendedMusic, "-af", "silencedetect=noise=-35dB:d=0.35", "-f", "null", "-"]);
    const holes = unexpectedSilences({
      windows: parseSilenceDetect(holeLog),
      durationSeconds: cursor,
      minDuration: 0.35,
      ignoreTailSeconds: 1.3,
    });
    let musicForMix = extendedMusic;
    if (holes.length) {
      const filled = path.join(dir, "standalone-music-filled.mp3");
      const enable = holes.map((hole) => `between(t,${Math.max(0, hole.start - 0.2).toFixed(2)},${Math.min(cursor, hole.end + 0.28).toFixed(2)})`).join("+");
      await run(bins.ffmpegPath, [
        "-y", "-i", extendedMusic, "-i", musicInput,
        "-filter_complex", `[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=start=${extendPlan.bodyStart.toFixed(2)}:end=${extendPlan.bodyEnd.toFixed(2)},asetpts=PTS-STARTPTS,aloop=loop=-1:size=2e9,atrim=duration=${cursor.toFixed(2)}[bed];[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[base];[bed]volume=0:enable='not(${enable})',volume=1:enable='${enable}'[fill];[base][fill]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[out]`,
        "-map", "[out]",
        "-c:a", "libmp3lame", "-ar", "48000", "-ac", "2",
        filled,
      ]);
      musicForMix = filled;
    }
    standaloneMusicUrl = musicForMix;
    const indoorEnd = shots.filter((shot) => shot.indoorOutdoor !== "outdoor" && !shot.id.includes("commercial") && !shot.id.includes("stall") && !shot.id.includes("pack")).reduce((sum, shot) => sum + shot.seconds, 0);
    const ambience = path.join(dir, "ambience.wav");
    await run(bins.ffmpegPath, [
      "-y",
      "-f", "lavfi", "-i", `anoisesrc=color=pink:amplitude=0.018:sample_rate=48000:duration=${cursor}`,
      "-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.02:sample_rate=48000:duration=${cursor}`,
      "-filter_complex", `[0:a]lowpass=f=700,volume=0.55,afade=t=out:st=${Math.max(0.2, indoorEnd - 0.4).toFixed(2)}:d=0.4[in];[1:a]lowpass=f=1100,volume=0.45,afade=t=in:st=${Math.max(0, indoorEnd - 0.2).toFixed(2)}:d=0.5[outb];[in][outb]amix=inputs=2:duration=first:normalize=0[a]`,
      "-map", "[a]", ambience,
    ]);
    await run(bins.ffmpegPath, [
      "-y", "-i", master, "-i", musicForMix, "-i", ambience,
      "-filter_complex", `[0:a]asplit=2[dlg][sc];[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${(state.musicVolumeAdjusted === true ? layers.standaloneMusicVolume : Math.max(layers.standaloneMusicVolume, RECOMMENDED_PREVIEW_BALANCE.standaloneMusicVolume)).toFixed(3)}[mraw];[mraw][sc]sidechaincompress=threshold=0.06:ratio=7:attack=30:release=420:makeup=1[ducked];[2:a]volume=0.22[amb];[dlg][ducked][amb]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-15:TP=-1.2:LRA=11[a]`,
      "-map", "0:v", "-map", "[a]",
      "-c:v", "copy", "-c:a", "aac", "-ar", String(STUDIO_MIX_SAMPLE_RATE), "-ac", "2",
      "-t", String(cursor),
      standalone,
    ]);
  } else if (state.music?.previewUrl && musicRightsFor(musicSource).bakeIntoDownloadableMp4) {
    await run(bins.ffmpegPath, ["-y", "-i", master, "-c", "copy", standalone]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-i", master, "-c", "copy", standalone]);
  }
  const font = await firstExisting([
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  ]);
  if (!font) throw new Error("FONT_MISSING");
  const officialSeries = isOfficialHomeCheffSeriesTitle(state.title);
  const badge = path.join(process.cwd(), "public", "studio", officialSeries ? "official-series-outro/credit-outline.png" : "layers-v73/credit-badge.png");
  const logo = path.join(process.cwd(), "public", "brand", "homecheff-mark.png");
  const marketCard = path.join(process.cwd(), "public", "studio", officialSeries ? "official-series-outro/market-card.png" : "layers-v73/market.png");
  const studioCard = path.join(process.cwd(), "public", "studio", officialSeries ? "official-series-outro/studio-card.png" : "layers-v73/studio.png");
  const endCard = path.join(process.cwd(), "public", "studio", officialSeries ? "official-series-outro/overlay-1080x1920.png" : "layers-v73/endcard.png");
  await access(badge);
  await access(logo);
  await access(marketCard);
  await access(studioCard);
  await access(endCard);
  const overlays = planLiveOverlays({
    title: officialSeries || episode3Finish ? state.title : null,
    episodeLabel: /dennenboom|episode 3|aflevering 3/i.test(state.title) ? "Aflevering 3" : null,
    commercialStart: emmaSpeech ? commercialStart : null,
    commercialSeconds: emmaSpeech ? Math.max(emmaSeconds, shots.filter((shot) => shot.offScreen).reduce((sum, shot) => sum + shot.seconds, 0)) : null,
    pictureSeconds: cursor,
    branding: true,
    commercialLines: emmaSpeech ? defaultCommercialCards(emmaSubtitle) : [],
  });
  if (state.localEndCardSeconds && state.localEndCardSeconds >= 2 && state.localEndCardSeconds <= 6) {
    overlays.endCardSeconds = state.localEndCardSeconds;
  }
  const marketTake = emmaTakes[0];
  const studioTake = emmaTakes[1];
  const commercialStartAt = marketTake?.start ?? commercialStart;
  const sequentialFinish = episode3Finish && commercialStartAt != null
    ? planSequentialFinish({
      pictureSeconds: cursor,
      emmaStart: commercialStartAt,
      emmaSeconds: marketTake?.seconds ?? emmaSeconds,
      studioSeconds: studioTake?.seconds ?? 4,
    })
    : null;
  if (sequentialFinish) {
    const cardOverlaps = countWindowOverlaps(commercialCardsFromPlan(sequentialFinish));
    const voiceOverlaps = countWindowOverlaps(commercialVoiceoversFromPlan(sequentialFinish));
    if (overlappingWindowQc("text", cardOverlaps).verdict === "fail" || overlappingWindowQc("voice", voiceOverlaps).verdict === "fail") {
      throw new Error("COMMERCIAL_OVERLAP");
    }
  }
  const poseStartPreview = sequentialFinish ? sequentialFinish.endStart : Math.max(0, cursor - 3);
  const episode3 = episode3Finish;
  const visibleCues = state.ownedMontage ? subtitleCues : subtitleCues
    .filter((cue) => !overlays.commercial.some((card) => cue.start < card.end && cue.end > card.start))
    .filter((cue) => !(episode3 && /10 MINUTEN EERDER/.test(cue.text)))
    .map((cue) => hideSubtitleOnEndCard(cue, poseStartPreview))
    .filter((cue): cue is LiveSubtitleCue => Boolean(cue));
  const pictureBranded = path.join(dir, "picture-branded.mp4");
  const draw: string[] = [];
  const textStyle = commercialDrawtextStyle(font);
  if (overlays.title) {
    const titleY = officialSeries ? 248 : 168;
    draw.push(`drawtext=${textStyle}:text='${escapeDrawtext(overlays.title)}':x=(w-text_w)/2:y=${titleY}:fontsize=54:enable='between(t,0.12,1.85)'`);
  }
  if (overlays.episodeLabel) {
    const episodeY = officialSeries ? 318 : 236;
    draw.push(`drawtext=${textStyle}:text='${escapeDrawtext(overlays.episodeLabel)}':x=(w-text_w)/2:y=${episodeY}:fontsize=32:enable='between(t,0.12,1.85)'`);
  }
  const flashbackTitle = shotStarts.get("ep3-flashback-transition");
  if (episode3 && flashbackTitle) {
    draw.push(`drawtext=${textStyle}:text='10 MINUTEN EERDER…':x=(w-text_w)/2:y=h*0.42:fontsize=52:enable='between(t,${flashbackTitle.start.toFixed(2)},${(flashbackTitle.start + flashbackTitle.seconds).toFixed(2)})'`);
  }
  const businessCardSeconds = episode3 ? 4 : 0;
  if (episode3 && commercialStartAt != null) {
    const emmaCardsEnd = sequentialFinish?.emmaEnd ?? (commercialStartAt + Math.max(businessCardSeconds + 3, marketTake?.seconds ?? 7));
    const cardEnd = Math.min(commercialStartAt + businessCardSeconds, emmaCardsEnd);
    draw.push(`drawtext=${textStyle}:text='Oliebollenkraam Vlaardingen':x=(w-text_w)/2:y=h*0.16:fontsize=42:enable='between(t,${commercialStartAt.toFixed(2)},${cardEnd.toFixed(2)})'`);
    draw.push(`drawtext=${textStyle}:text='Bij de Praxis':x=(w-text_w)/2:y=h*0.22:fontsize=36:enable='between(t,${commercialStartAt.toFixed(2)},${cardEnd.toFixed(2)})'`);
    const deliveryStart = cardEnd;
    const deliveryEnd = emmaCardsEnd;
    draw.push(`drawtext=${textStyle}:text='Liever laten bezorgen?':x=(w-text_w)/2:y=h*0.70:fontsize=34:enable='between(t,${deliveryStart.toFixed(2)},${deliveryEnd.toFixed(2)})'`);
    draw.push(`drawtext=${textStyle}:text='Beschikbare bezorgers in de buurt':x=(w-text_w)/2:y=h*0.755:fontsize=28:enable='between(t,${deliveryStart.toFixed(2)},${deliveryEnd.toFixed(2)})'`);
    draw.push(`drawtext=${textStyle}:text='homecheff.eu':x=(w-text_w)/2:y=h*0.805:fontsize=32:enable='between(t,${deliveryStart.toFixed(2)},${deliveryEnd.toFixed(2)})'`);
  }
  const marketStart = sequentialFinish?.marketStart ?? (episode3 && commercialStartAt != null ? commercialStartAt + 7 : commercialStartAt + businessCardSeconds);
  const marketEnd = sequentialFinish?.marketEnd ?? (commercialStartAt + Math.max(marketTake?.seconds ?? 0, 2.2));
  const studioStart = sequentialFinish?.studioStart ?? studioTake?.start ?? null;
  const studioEnd = sequentialFinish?.studioEnd ?? (studioTake ? studioTake.start + studioTake.seconds : null);
  const badgeX = officialSeries ? 64 : 36;
  const badgeY = officialSeries ? 154 : 48;
  const badgeEnable = officialSeries ? `:enable='lt(t,${poseStartPreview.toFixed(2)})'` : "";
  const seriesFinishCards = episode3Finish || officialSeries;
  const brandedFilter = seriesFinishCards
    ? [
      `[1:v]scale=420:-1[badge]`,
      `[0:v][badge]overlay=${badgeX}:${badgeY}${badgeEnable}${draw.length ? `,${draw.join(",")}` : ""}[base]`,
      `[2:v]scale=1080:1920,format=rgba[market]`,
      `[3:v]scale=1080:1920,format=rgba[studio]`,
      `[base][market]overlay=0:0:enable='between(t,${marketStart.toFixed(2)},${Math.max(marketStart + 0.4, marketEnd).toFixed(2)})'[withmarket]`,
      studioStart != null && studioEnd != null
        ? `[withmarket][studio]overlay=0:0:enable='between(t,${studioStart.toFixed(2)},${studioEnd.toFixed(2)})'[v]`
        : `[withmarket]copy[v]`,
    ].join(";")
    : `[1:v]scale=420:-1[badge];[0:v][badge]overlay=${badgeX}:${badgeY}${badgeEnable}${draw.length ? `,${draw.join(",")}` : ""}[v]`;
  await run(bins.ffmpegPath, seriesFinishCards
    ? [
      "-y", "-i", standalone, "-i", badge, "-i", marketCard, "-i", studioCard,
      "-filter_complex", brandedFilter,
      "-map", "[v]", "-map", "0:a",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy",
      pictureBranded,
    ]
    : [
      "-y", "-i", standalone, "-i", badge,
      "-filter_complex", brandedFilter,
      "-map", "[v]", "-map", "0:a",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy",
      pictureBranded,
    ]);
  const lastShot = shots.at(-1);
  const dedicatedEndCard = !state.ownedMontage && Boolean(lastShot && !lastShot.speech && !lastShot.lipsync);
  const hasFinalPose = state.shots.some((shot) => shot.id.includes("final-pose")) || dedicatedEndCard;
  const branded = path.join(dir, "branded.mp4");
  const poseStart = sequentialFinish ? sequentialFinish.endStart : Math.max(0, cursor - overlays.endCardSeconds);
  const followPlan = seriesFollowCtaPlan({
    durationSeconds: cursor,
    title: state.title,
    officialSeries,
    enabled: state.followCta,
    text: state.followCtaText,
  });
  const followDraw = seriesFollowCtaDrawtext({
    fontBold: font.includes("Bold") ? font : "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    plan: followPlan,
  });
  const brandOverlay = `[1:v]scale=1080:1920,format=rgba[end];[0:v][end]overlay=0:0:enable='gte(t,${poseStart.toFixed(2)})'[v]`;
  if (dedicatedEndCard && !state.shots.some((shot) => shot.id.includes("final-pose"))) {
    const lockup = path.join(process.cwd(), "public", "studio", "official-series-outro", "logo-lockup.png");
    await access(lockup);
    await run(bins.ffmpegPath, [
      "-y", "-i", pictureBranded, "-i", lockup,
      "-filter_complex",
      `[1:v]scale=360:-1[logo];[0:v][logo]overlay=(W-w)/2:H-h-120:enable='gte(t,${poseStart.toFixed(2)})'[v]`,
      "-map", "[v]", "-map", "0:a",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy",
      branded,
    ]);
  } else if (hasFinalPose) {
    await run(bins.ffmpegPath, [
      "-y", "-i", pictureBranded, "-i", endCard,
      "-filter_complex", brandOverlay,
      "-map", "[v]", "-map", "0:a",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy",
      branded,
    ]);
  } else {
    const affiliateFilm = /affiliatefilm/i.test(state.title);
    const endLogo = affiliateFilm
      ? path.join(process.cwd(), "public", "studio", "official-series-outro", "logo-lockup.png")
      : logo;
    if (affiliateFilm) await access(endLogo);
    const endHold = path.join(dir, "endhold.mp4");
    const customEndCopy = path.join(dir, "end-card-copy.txt");
    const useCustomCopy = Boolean(state.ownedMontage && state.localEndCardText);
    if (useCustomCopy) await writeFile(customEndCopy, state.localEndCardText!, "utf8");
    const endLine = useCustomCopy ? `textfile='${customEndCopy}':expansion=none` : "text='homecheff.eu'";
    const endCopy = affiliateFilm
      ? `[withlogo]drawtext=${commercialDrawtextStyle(font)}:text='Ontdek het affiliateprogramma.':x=(w-text_w)/2:y=h*0.40:fontsize=42,drawtext=${commercialDrawtextStyle(font)}:text='Deel. Verbind. Verdien.':x=(w-text_w)/2:y=h*0.48:fontsize=40,drawtext=${commercialDrawtextStyle(font)}:text='HomeCheff.eu':x=(w-text_w)/2:y=h*0.56:fontsize=36[v]`
      : `[withlogo]drawtext=${commercialDrawtextStyle(font)}:text='HomeCheff':x=(w-text_w)/2:y=h*0.34:fontsize=64,drawtext=${commercialDrawtextStyle(font)}:${endLine}:x=(w-text_w)/2:y=h*0.40:fontsize=36,drawtext=${commercialDrawtextStyle(font)}:text='HomeCheff Studio':x=(w-text_w)/2:y=h*0.78:fontsize=28[v]`;
    const endBase = affiliateFilm
      ? `color=c=0x10261C:s=1080x1920:d=${overlays.endCardSeconds}:r=24,format=yuv420p[base]`
      : `[0:v]trim=start=${Math.max(0, cursor - 0.08).toFixed(2)}:duration=0.08,setpts=PTS-STARTPTS,scale=1080:1920[bg];[bg]loop=loop=${Math.round(overlays.endCardSeconds * 24)}:size=1:start=0,trim=duration=${overlays.endCardSeconds},setpts=PTS-STARTPTS[base]`;
    await run(bins.ffmpegPath, [
      "-y", "-i", pictureBranded, "-i", endLogo, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
      "-filter_complex",
      `${endBase};[1:v]scale=360:-1[logo];[base][logo]overlay=(W-w)/2:H*0.18[withlogo];${endCopy}`,
      "-map", "[v]", "-map", "2:a",
      "-t", String(overlays.endCardSeconds),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2",
      endHold,
    ]);
    if (options?.preserveExactSeconds) {
      // MP4 container durations include AAC priming/padding. Joining on those
      // timestamps can duplicate a video frame at the end-card cut.
      await concatTimedClips({ ffmpegPath: bins.ffmpegPath, clips: [pictureBranded, endHold],
        durations: [cursor, overlays.endCardSeconds], outputPath: branded, limitToTimeline: true });
    } else {
      const brandedList = path.join(dir, "branded-concat.txt");
      await writeFile(brandedList, `file '${pictureBranded}'\nfile '${endHold}'\n`);
      await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", brandedList, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2", branded]);
    }
  }
  if (followDraw) {
    const followed = path.join(dir, "branded-follow.mp4");
    const brandedSeconds = bins.ffprobeExists ? await probeSeconds(bins.ffprobePath, branded) : cursor;
    const timedPlan = seriesFollowCtaPlan({
      durationSeconds: brandedSeconds,
      title: state.title,
      officialSeries,
      enabled: state.followCta,
      text: state.followCtaText,
    });
    const timedFollow = seriesFollowCtaDrawtext({
      fontBold: font.includes("Bold") ? font : "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
      plan: timedPlan,
    });
    if (timedPlan.enabled && timedPlan.officialLayout) {
      const heightOut = bins.ffprobeExists
        ? await run(bins.ffprobePath, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "csv=p=0", branded])
        : "1920";
      const overlayFile = path.join(process.cwd(), officialFollowCtaOverlayPath(Number(heightOut.trim()) || 1920));
      await access(overlayFile);
      const start = timedPlan.startSeconds.toFixed(3);
      await run(bins.ffmpegPath, [
        "-y", "-i", branded, "-loop", "1", "-i", overlayFile,
        "-filter_complex",
        `[1:v]format=rgba,fade=t=in:st=${start}:d=${timedPlan.fadeSeconds.toFixed(3)}:alpha=1[cta];[0:v][cta]overlay=0:0:enable='gte(t,${start})':shortest=1[v]`,
        "-map", "[v]", "-map", "0:a",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy",
        followed,
      ]);
      await copyFile(followed, branded);
    } else if (timedFollow) {
      await run(bins.ffmpegPath, [
        "-y", "-i", branded,
        "-vf", timedFollow,
        "-map", "0:v", "-map", "0:a",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy",
        followed,
      ]);
      await copyFile(followed, branded);
    }
  }
  const poster = path.join(dir, "cover.jpg");
  const posterCandidates: Array<{ timeSeconds: number; blurScore: number; path: string }> = [];
  const posterTimes = [0.8, 1.0, 1.2, 1.4].filter((stamp) => stamp < cursor - 1 / 24);
  for (const stamp of posterTimes.length ? posterTimes : [0]) {
    const candidate = path.join(dir, `cover-${stamp.toFixed(3)}.jpg`);
    await run(bins.ffmpegPath, ["-y", "-ss", stamp.toFixed(3), "-i", master, "-frames:v", "1", "-q:v", "3", candidate]);
    if (!existsSync(candidate)) continue;
    const { data, info } = await sharp(candidate).greyscale().raw().toBuffer({ resolveWithObject: true });
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < info.height - 1; y += 3) {
      for (let x = 1; x < info.width - 1; x += 3) {
        const i = y * info.width + x;
        const lap = (data[i - 1] ?? 0) + (data[i + 1] ?? 0) + (data[i - info.width] ?? 0) + (data[i + info.width] ?? 0) - 4 * (data[i] ?? 0);
        sum += lap;
        sumSq += lap * lap;
        count += 1;
      }
    }
    const mean = count ? sum / count : 0;
    posterCandidates.push({ timeSeconds: stamp, blurScore: count ? sumSq / count - mean * mean : 0, path: candidate });
  }
  const posterPick = selectBestStillFrame(posterCandidates.map((item) => ({
    timeSeconds: item.timeSeconds,
    blurScore: item.blurScore,
    motionBlur: item.blurScore < 40,
  })));
  const sharpestPoster = [...posterCandidates].sort((left, right) => right.blurScore - left.blurScore)[0];
  if (sharpestPoster) await copyFile(sharpestPoster.path, poster);
  else await run(bins.ffmpegPath, ["-y", "-i", master, "-frames:v", "1", "-q:v", "3", poster]);
  void posterPick;
  const audio = path.join(dir, "audio-master.m4a");
  await run(bins.ffmpegPath, ["-y", "-i", branded, "-vn", "-c:a", "aac", audio]);
  const silenceLog = await run(bins.ffmpegPath, ["-i", audio, "-af", "silencedetect=noise=-38dB:d=0.45", "-f", "null", "-"]);
  const audioSeconds = bins.ffprobeExists ? await probeSeconds(bins.ffprobePath, audio) : cursor;
  const directedSilence = [{ start: Math.max(0, audioSeconds - 1.3), end: audioSeconds, reason: "musical-fade-out" }];
  let silenceWalk = 0;
  for (const [index, shot] of shots.entries()) {
    const start = silenceWalk;
    const end = index === shots.length - 1 ? Math.max(silenceWalk + shot.seconds, audioSeconds) : silenceWalk + shot.seconds;
    if (!shot.speech) directedSilence.push({ start: Math.max(0, start - 0.12), end: end + 0.2, reason: "silent-shot" });
    else {
      const speechEnd = start + Math.min(shot.seconds, shot.speechSeconds ?? shot.seconds);
      if (end - speechEnd > 0.2) directedSilence.push({ start: Math.max(start, speechEnd - 0.5), end: end + 0.25, reason: "hold-after-line" });
      const turnSeconds = shot.speechTurnSeconds ?? [];
      if (turnSeconds.length > 1) {
        let turnCursor = start;
        for (let turn = 0; turn < turnSeconds.length - 1; turn += 1) {
          turnCursor += turnSeconds[turn] ?? 0;
          directedSilence.push({
            start: Math.max(start, turnCursor - 0.35),
            end: Math.min(end, turnCursor + 0.5),
            reason: "dialogue-turn-gap",
          });
          turnCursor += 0.12;
        }
      }
    }
    silenceWalk += shot.seconds;
  }
  const unexpected = unexpectedSilences({
    windows: parseSilenceDetect(silenceLog),
    durationSeconds: audioSeconds,
    minDuration: 0.45,
    ignoreTailSeconds: 1.3,
    directed: directedSilence,
  });
  if (unexpected.length) {
    throw new Error(`UNEXPECTED_SILENCE_${unexpected.map((window) => `${window.start.toFixed(2)}-${window.end.toFixed(2)}`).join("_")}`);
  }
  const srtPath = path.join(dir, "dialogue.srt");
  await writeFile(srtPath, srtText);
  const assPath = path.join(dir, "dialogue.ass");
  const raisedWindows = state.ownedMontage ? [] : [
    { start: marketStart, end: Math.max(marketStart + 0.4, marketEnd) },
    ...(studioStart != null && studioEnd != null ? [{ start: studioStart, end: studioEnd }] : []),
    { start: poseStartPreview, end: cursor },
  ];
  await writeFile(assPath, liveSubtitleAss(visibleCues, 1080, 1920, state.styleEdit?.subtitleScale ?? 1, raisedWindows));
  const vttText = liveSubtitleVtt(visibleCues);
  const subtitled = path.join(dir, "subtitled.mp4");
  const full = path.join(dir, "full.mp4");
  const durationSeconds = hasFinalPose ? cursor : cursor + overlays.endCardSeconds;
  const burnCaptions = (source: string, result: string, duration: number) => run(bins.ffmpegPath, [
    "-y", "-i", source, "-vf", `ass=${assPath}`, "-c:a", "copy",
    ...(options?.preserveExactSeconds ? ["-frames:v", String(Math.round(duration * 24))] : []), result,
  ]);
  await burnCaptions(standalone, subtitled, cursor);
  await burnCaptions(branded, full, durationSeconds);
  const dialogueStem = path.join(dir, "dialogue-stem.m4a");
  if (dialogueClips.length) {
    const dialogueArgs = ["-y"];
    for (const clip of dialogueClips) dialogueArgs.push("-i", clip);
    const dialogueFilters = dialogueClips.map((_, index) => `[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=duration=${clipDurations[index]!.toFixed(6)},asetpts=PTS-STARTPTS[d${index}]`);
    dialogueFilters.push(`${dialogueClips.map((_, index) => `[d${index}]`).join("")}concat=n=${dialogueClips.length}:v=0:a=1[a]`);
    dialogueArgs.push("-filter_complex", dialogueFilters.join(";"), "-map", "[a]", "-c:a", "aac", "-ar", "48000", "-ac", "2", dialogueStem);
    await run(bins.ffmpegPath, dialogueArgs);
  } else {
    await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "1", "-c:a", "aac", dialogueStem]);
  }
  const commercialStem = path.join(dir, "commercial-stem.m4a");
  if (emmaTakes.length) {
    const emmaList = path.join(dir, "emma-concat.txt");
    await writeFile(emmaList, emmaTakes.map((take) => `file '${take.path}'`).join("\n"));
    await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", emmaList, "-c:a", "aac", commercialStem]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "1", "-c:a", "aac", commercialStem]);
  }
  return {
    master,
    branded,
    poster,
    audio,
    subtitled,
    dialogueStem,
    commercialStem,
    sfxStem,
    standalone,
    full,
    srt: srtText,
    vtt: vttText,
    durationSeconds,
    sfxCues: resolvedCues.map((cue) => ({ ...cue, url: pinnedEffects.get(cue.id) ?? cue.url })),
    standaloneMusicUrl,
    subtitleCues: visibleCues,
    endCard: true,
    endCardSeconds: hasFinalPose ? 0 : overlays.endCardSeconds,
    shots,
    audioLayers: layers,
    commercialText: overlays.commercial.length > 0,
    textOverlapCount: sequentialFinish ? countWindowOverlaps(commercialCardsFromPlan(sequentialFinish)) : 0,
    voiceOverlapCount: sequentialFinish ? countWindowOverlaps(commercialVoiceoversFromPlan(sequentialFinish)) : 0,
    unexpectedSilenceCount: unexpected.length,
    commercialCards: sequentialFinish ? commercialCardsFromPlan(sequentialFinish).filter((card) => card.id !== "emma") : undefined,
  };
}

function cuePanFilter(pan?: number): string {
  if (typeof pan !== "number" || !Number.isFinite(pan) || pan === 0) return "";
  const clamped = Math.max(-1, Math.min(1, pan));
  const left = (1 - clamped) / 2 + 0.15;
  const right = (1 + clamped) / 2 + 0.15;
  return `,pan=stereo|c0=${left.toFixed(3)}*c0+${(0.18 * (1 - Math.abs(clamped))).toFixed(3)}*c1|c1=${right.toFixed(3)}*c1+${(0.18 * (1 - Math.abs(clamped))).toFixed(3)}*c0`;
}

function sfxPrompt(cue: EventSfxCue): string {
  if (cue.family === "christmas_bell" && cue.pitch === "high") return "One bright high Christmas bell ding, clean musical, short natural decay, no melody, no voice";
  if (cue.family === "christmas_bell") return "One clearly lower longer warm Christmas bell dong, low pitch around 500 Hz, same family as a high Christmas bell, warm decay, no bright high ding, no voice";
  if (cue.family === "reggae_drumfill") return "Short subtle reggae drum fill, two muted percussion hits then a light rimshot, no laugh track, no explosion, no voice";
  if (cue.family === "chew") return "Subtle natural chewing of fried dough, quiet close mouth sounds, no speech";
  if (cue.family === "custom" && /zak|bag|ritsel/i.test(cue.label)) return "Soft paper bag rustle, quiet close handling, no voice";
  return cue.label;
}

async function verifyFinalFile(file: string, expectedSeconds: number, expectedFrameCount?: number) {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffprobeExists) throw new Error("FINAL_QC_PROBE_UNAVAILABLE");
  const metadata = JSON.parse(await run(bins.ffprobePath, ["-v", "error", "-show_entries",
    "stream=codec_type,width,height,duration:format=duration", "-of", "json", file]));
  const decoded = await run(bins.ffmpegPath, ["-nostdin", "-nostats", "-xerror", "-v", "info", "-threads", "2",
    "-i", file, "-map", "0:v:0", "-map", "0:a:0", "-af", "ebur128=framelog=verbose:peak=true",
    "-threads", "2", "-progress", "pipe:1", "-f", "null", "-"], true);
  const frames = [...decoded.matchAll(/^frame=(\d+)$/gm)].at(-1)?.[1];
  const stream = metadata.streams?.find((stream: { codec_type?: string }) => stream.codec_type === "video");
  if (stream) stream.nb_read_frames = frames;
  const rejected = verifyLiveExport({ probe: metadata, expectedSeconds, expectedFrameCount, peakDbTp: measuredExportPeak(decoded) })
    .filter((finding) => finding.verdict === "fail");
  if (rejected.length) throw new Error(`FINAL_QC_FAILED:${rejected.map((finding) => finding.id).join(",")}`);
}

export async function finishLiveCaptionRevision(input: { userId: string; projectId: string; sourceVersion: number;
  instruction: LiveCaptionEdit | { changes: EditorChange[] };
  progress?: import("@/server/studio/local-montage-queue").LocalMontageProgress }) {
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId },
    select: { id: true, ownerId: true, studioHandoffJson: true, updatedAt: true } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  let state = readLiveProductionState(project.studioHandoffJson);
  if (!state?.previewVersion || !state.durationSeconds || !state.srt || !state.brandedUrl ||
      !["completed", "awaiting_final_approval"].includes(state.status)) throw new Error("CAPTIONS_SOURCE_MISSING");
  if (state.previewVersion !== input.sourceVersion) throw new Error("STALE_REVIEW_VERSION");
  const source = await prisma.projectRenderVersion.findFirst({
    where: { projectId: project.id, renderVersionNumber: state.previewVersion, status: "completed", isDefault: true },
  });
  if (!source) throw new Error("STALE_REVIEW_VERSION");
  const settings = settingsRecord(source.settingsSnapshot);
  if (settings.brandedUrl !== state.brandedUrl) throw new Error("CAPTIONS_SOURCE_MISSING");
  if (state.ownedMontage) state = restoreOwnedVersionTimeline(state, settings.editableTimeline);
  const captionEdit = input.instruction;
  const previousScale = state.styleEdit?.subtitleScale ?? 1;
  const editorScale = "changes" in captionEdit ? captionEdit.changes.find((item) => item.kind === "subtitleScale")?.scale : undefined;
  const scale = "scale" in captionEdit ? captionEdit.scale : editorScale ?? previousScale;
  if (!Number.isFinite(scale) || scale < 0.8 || scale > 1.4) throw new Error("CAPTIONS_INVALID_STYLE");
  if ("scale" in captionEdit && scale === previousScale) return { live: state, changed: false };
  const original = existingCaptionCues(state.srt ?? "", state.durationSeconds ?? 0);
  const editor = "changes" in captionEdit ? applyEditorCaptionChanges(original, captionEdit.changes) : null;
  if (editor && !editor.changed && scale === previousScale) throw new Error("EDITOR_NO_CHANGES");
  const cues = editor?.cues ?? ("from" in captionEdit ? applyCaptionCorrection(original, captionEdit) : original);
  if (!cues) throw new Error("CAPTION_TEXT_NOT_UNIQUE");
  const shots = state.ownedMontage ? withOwnedMontageCaptionCorrection(state.shots, cues) : state.shots;
  const ownerPrefix = `/studio/${project.ownerId}/live/${project.id}/`;
  const brandedSource = state.brandedUrl!;
  const cleanStandalone = stringUrl(settings.standaloneUrl) ?? brandedSource;
  for (const raw of [brandedSource, cleanStandalone]) {
    const url = new URL(raw, "https://studio.homecheff.eu");
    if (url.protocol !== "https:" || !url.hostname.endsWith(".private.blob.vercel-storage.com") || !url.pathname.startsWith(ownerPrefix)) {
      throw new Error("CAPTIONS_PRIVATE_SOURCE_REQUIRED");
    }
  }
  const dir = await mkdtemp(path.join(tmpdir(), "hc-live-captions-"));
  const started = performance.now();
  try {
    let sourceDownload = 0;
    await input.progress?.stage("montage");
    const bins = await resolveFfmpegBinaries();
    if (!bins.ffmpegExists || !bins.ffprobeExists) throw new Error("FFMPEG_MISSING");
    const srtText = liveSubtitleSrt(cues);
    const overlay = path.join(dir, "dialogue.ass");
    await writeFile(overlay, liveSubtitleAss(cues, 1080, 1920, scale));
    const render = async (url: string, name: string) => {
      const clean = path.join(dir, `${name}-clean.mp4`);
      const result = path.join(dir, `${name}.mp4`);
      const sourceStarted = performance.now();
      const bytes = await download(url);
      sourceDownload += performance.now() - sourceStarted;
      await writeFile(clean, bytes);
      const inputInfo = JSON.parse(await run(bins.ffprobePath, ["-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=nb_frames,duration:format=duration", "-of", "json", clean]));
      const frameCount = Number(inputInfo.streams?.[0]?.nb_frames);
      const duration = Number(inputInfo.streams?.[0]?.duration ?? inputInfo.format?.duration);
      if (!Number.isInteger(frameCount) || frameCount < 1 || !Number.isFinite(duration) || duration <= 0) throw new Error("CAPTIONS_INVALID_SOURCE");
      await run(bins.ffmpegPath, liveCaptionRenderArgs(clean, overlay, result));
      return { result, duration, frameCount };
    };
    const fullFile = await render(brandedSource, "full");
    const subFile = cleanStandalone === brandedSource ? fullFile : await render(cleanStandalone, "subtitled");
    const montageMs = Math.round(Math.max(0, performance.now() - started - sourceDownload));
    await input.progress?.stage("verification");
    const checkStart = performance.now();
    await verifyFinalFile(fullFile.result, fullFile.duration, fullFile.frameCount);
    if (subFile !== fullFile) await verifyFinalFile(subFile.result, subFile.duration, subFile.frameCount);
    const verificationMs = Math.round(performance.now() - checkStart);
    await input.progress?.stage("storage");
    const saveStart = performance.now();
    const exportId = randomUUID();
    const upload = (name: string, body: Buffer | string, contentType: string) => persistLiveProductionBytes({
      ownerId: project.ownerId, pathname: `${ownerPrefix.slice(1)}caption-${exportId}/${name}`, body, contentType,
      addRandomSuffix: false, allowOverwrite: false,
      context: { uploadTarget: "live-production-export", provider: "vercel_blob" },
    });
    const full = await upload("full.mp4", await readFile(fullFile.result), "video/mp4");
    const subtitled = subFile === fullFile ? full : await upload("subtitled.mp4", await readFile(subFile.result), "video/mp4");
    const srt = await upload("dialogue.srt", srtText, "application/x-subrip");
    const vtt = await upload("dialogue.vtt", liveSubtitleVtt(cues), "text/vtt");
    const assets = { fullUrl: full.url, subtitledUrl: subtitled.url, srtUrl: srt.url, vttUrl: vtt.url };
    const exportMeasurements = { montageMs, verificationMs, storageMs: Math.round(performance.now() - saveStart), sourceDownloadMs: Math.round(sourceDownload) };
    const previewVersion = input.sourceVersion + 1;
    const next: LiveProductionState = { ...state, ...assets, shots, previewVersion, srt: srtText, captionOnlyRevision: !state.ownedMontage,
      styleEdit: { ...state.styleEdit, subtitleScale: scale }, status: "awaiting_final_approval",
      finalApproval: null, internalQcPassed: false, qcNeedsReview: true, savedForLater: false, exportMeasurements };
    await prisma.$transaction(async (tx) => {
      const locked = await tx.animationProject.updateMany({ where: { id: project.id, ownerId: input.userId, updatedAt: project.updatedAt },
        data: { status: next.status, studioHandoffJson: {
          ...settingsRecord(project.studioHandoffJson), liveProduction: next, importedMasterUrl: full.url,
        } as Prisma.InputJsonValue } });
      if (locked.count !== 1) throw new Error("STALE_REVIEW_VERSION");
      await tx.projectRenderVersion.update({ where: { id: source.id }, data: { isDefault: false } });
      const finalVideoUrl = `/api/studio/creative-production/media?projectId=${project.id}&version=${previewVersion}`;
      await tx.projectRenderVersion.create({ data: {
        projectId: project.id, renderVersionNumber: previewVersion, kind: "revision", status: "completed", isDefault: true,
        createdFromRenderId: source.id, sourceImageSetId: source.sourceImageSetId,
        promptSnapshot: source.promptSnapshot ?? Prisma.JsonNull,
        storyboardSnapshot: source.storyboardSnapshot ?? Prisma.JsonNull,
        settingsSnapshot: { ...settings, ...assets, liveMasterUrl: full.url, importedMasterUrl: full.url, qcNeedsReview: true, exportMeasurements,
          ...(state.ownedMontage ? { editableTimeline: liveMontageTimelineSnapshot(next) }
            : settings.editableTimeline ? { editableTimeline: { ...settingsRecord(settings.editableTimeline), srt: next.srt, styleEdit: next.styleEdit } } : {})
        } as Prisma.InputJsonValue,
        versionNote: "Ondertiteling aangepast; beeldtijdlijn en audio hergebruikt", finalVideoUrl,
        cleanVideoUrl: `${finalVideoUrl}&clean=1`, completedAt: new Date(),
      } });
      await input.progress?.saved(tx, previewVersion, exportMeasurements);
    });
    return { live: next, changed: true };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function finishLiveMontage(input: { userId: string; projectId: string; force?: boolean; forceNewVersion?: boolean; reuseOnly?: boolean; versionNote?: string; previewKind?: "storyboard" | "final";
  initialOwnedMontage?: { state: LiveProductionState; files: ReadonlyMap<string, string>; updatedAt: Date; sourcePreparationMs: number; sourceDownloadMs?: number };
  timelineRevision?: { instruction: string; sourceVersion: number } | EditorWork;
  progress?: import("@/server/studio/local-montage-queue").LocalMontageProgress }): Promise<LiveProductionState> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: { id: true, ownerId: true, updatedAt: true, studioHandoffJson: true, renderVersions: { select: { id: true, isDefault: true, status: true, renderVersionNumber: true, promptSnapshot: true, settingsSnapshot: true } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  if (!input.reuseOnly) {
    const owner = await prisma.user.findUnique({ where: { id: input.userId }, select: { email: true } });
    enterPaidActor(owner?.email ?? null);
  }
  const initial = input.initialOwnedMontage;
  const existingState = readLiveProductionState(project.studioHandoffJson);
  if (initial && (existingState || project.renderVersions.length || initial.updatedAt.getTime() !== project.updatedAt.getTime())) {
    throw new Error("MONTAGE_NEW_DRAFT_REQUIRED");
  }
  let state = initial?.state ?? existingState;
  if (!state) throw new Error("LIVE_STATE_MISSING");
  const revision = input.timelineRevision;
  const editWork = revision && "changes" in revision ? revision : null;
  const revisionEdit = revision && "instruction" in revision ? parseLiveTimelineEdit(revision.instruction) : null;
  const currentVersion = project.renderVersions.find((row) =>
    row.renderVersionNumber === state!.previewVersion && row.isDefault && row.status === "completed");
  const revisionSource = revision && project.renderVersions.find((row) =>
    row.renderVersionNumber === revision.sourceVersion && row.status === "completed" && (editWork || row.isDefault));
  if (revision) {
    if (!input.reuseOnly || !input.forceNewVersion || input.previewKind !== "final" || (!revisionEdit && !editWork)) {
      throw new Error("MALFORMED_TIMELINE_REVISION");
    }
    if (!revisionSource || !currentVersion || state.previewVersion !== (editWork?.activeVersion ?? revision.sourceVersion) ||
        settingsRecord(currentVersion.settingsSnapshot).brandedUrl !== state.brandedUrl) throw new Error("STALE_REVIEW_VERSION");
    if (editWork) {
      state = planEditorTimeline(prepareEditorTimeline(state, editWork.sourceVersion, revisionSource.settingsSnapshot), editWork);
    } else {
      if (state.ownedMontage) state = restoreOwnedVersionTimeline(state, settingsRecord(revisionSource.settingsSnapshot).editableTimeline);
      const prepared = planLiveTimelineEdit(state, revisionEdit!);
      if (!prepared.ok) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
      if (!prepared.changed) return state;
      state = prepared.state;
    }
  }
  const handoffMusic = project.studioHandoffJson && typeof project.studioHandoffJson === "object"
    ? (project.studioHandoffJson as { music?: SelectedMusic }).music ?? null
    : null;
  if (!revision && !state.ownedMontage && handoffMusic && !state.music) state.music = handoffMusic;
  const priorSameQuote = [...project.renderVersions].reverse().find((row) => {
    const snapshot = row.promptSnapshot as { quoteHash?: string } | null;
    return snapshot?.quoteHash === state.quoteHash;
  });
  const priorSettings = settingsRecord(priorSameQuote?.settingsSnapshot);
  if (!revision && !state.sfxStemUrl) state.sfxStemUrl = stringUrl(priorSettings.sfxStemUrl);
  if (!revision && !state.standaloneMusicUrl) state.standaloneMusicUrl = stringUrl(priorSettings.standaloneMusicUrl);
  if (!revision && (!state.sfxCues?.length || state.sfxCues.every((cue) => !cue.url)) && Array.isArray(priorSettings.sfxCues)) {
    state.sfxCues = priorSettings.sfxCues as EventSfxCue[];
  }
  if (!revision && !input.force && state.status === "completed" && state.masterUrl) return state;
  const dir = await mkdtemp(path.join(tmpdir(), "hc-live-"));
  let durableSaved = false;
  try {
  await input.progress?.stage("montage");
  const montageStart = performance.now();
  const previewKind = input.previewKind ?? (state.previewKind === "storyboard" ? "storyboard" : "final");
  if (previewKind === "final" && !revision) {
    let localPictureChanged = false;
    for (const shot of state.shots) {
      if (!shot.localPicture || shot.motionUrl) continue;
      const website = await assembleLiveDialogue({
        userId: input.userId,
        projectId: input.projectId,
        shotId: shot.id,
        action: "website-clip",
        shotSeconds: shot.seconds,
      });
      shot.motionUrl = website.url;
      localPictureChanged = true;
    }
    if (localPictureChanged) await saveLiveProductionState(project.id, state);
  }
  let sourceDownload = 0;
  const files = await assembleLiveMontage(state, dir, previewKind, {
    preserveExactSeconds: input.reuseOnly || Boolean(state.ownedMontage),
    reuseOnly: input.reuseOnly || Boolean(state.ownedMontage),
    sourceFiles: initial?.files,
    onSourceDownload: (ms) => { sourceDownload += ms; },
  });
  const montageMs = Math.round(Math.max(0, performance.now() - montageStart - sourceDownload));
  await input.progress?.stage("verification");
  const qcStart = performance.now();
  if (previewKind === "final") await verifyFinalFile(files.full, files.durationSeconds,
    revision || initial ? Math.round(files.durationSeconds * 24) : undefined);
  const verificationMs = Math.round(performance.now() - qcStart);
  await input.progress?.stage("storage");
  const storageStart = performance.now();
  const latestVersions = await prisma.projectRenderVersion.findMany({
    where: { projectId: project.id },
    select: { id: true, renderVersionNumber: true, promptSnapshot: true, settingsSnapshot: true },
  });
  const latestVersionNumber = Math.max(0, ...latestVersions.map((row) => row.renderVersionNumber));
  const latestSameQuote = [...latestVersions].reverse().find((row) => {
    const snapshot = row.promptSnapshot as { quoteHash?: string } | null;
    return snapshot?.quoteHash === state.quoteHash;
  });
  const nextVersion = latestVersionNumber + (input.forceNewVersion || !latestSameQuote || latestSameQuote.renderVersionNumber !== latestVersionNumber ? 1 : 0);
  const versionNumber = Math.max(1, nextVersion || 1);
  const existingUrls = latestVersions.flatMap((row) => {
    const snapshot = row.settingsSnapshot && typeof row.settingsSnapshot === "object" && !Array.isArray(row.settingsSnapshot)
      ? Object.values(row.settingsSnapshot as Record<string, unknown>).filter((value): value is string => typeof value === "string")
      : [];
    return snapshot;
  });
  const prefix = unusedExportPrefix(versionNumber, existingUrls);
  const upload = async (name: string, body: Buffer | string, contentType: string) => persistLiveProductionBytes({
    ownerId: project.ownerId,
    pathname: `studio/${project.ownerId}/live/${project.id}/${prefix}${name}`,
    body,
    contentType,
    addRandomSuffix: true,
    allowOverwrite: false,
    context: { uploadTarget: "live-production-export", provider: "vercel_blob" },
  });
  const master = await upload("master.mp4", await readFile(files.master), "video/mp4");
  const branded = await upload("branded.mp4", await readFile(files.branded), "video/mp4");
  const poster = await upload("cover.jpg", await readFile(files.poster), "image/jpeg");
  const audio = await upload("audio-master.m4a", await readFile(files.audio), "audio/mp4");
  const srt = await upload("dialogue.srt", files.srt, "application/x-subrip");
  const vtt = await upload("dialogue.vtt", files.vtt, "text/vtt");
  const subtitled = await upload("subtitled.mp4", await readFile(files.subtitled), "video/mp4");
  const dialogueStem = await upload("dialogue-stem.m4a", await readFile(files.dialogueStem), "audio/mp4");
  const commercialStem = await upload("commercial-stem.m4a", await readFile(files.commercialStem), "audio/mp4");
  const sfxStem = await upload("sfx-stem.m4a", await readFile(files.sfxStem), "audio/mp4");
  const standalone = await upload("standalone.mp4", await readFile(files.standalone), "video/mp4");
  const full = await upload("full.mp4", await readFile(files.full), "video/mp4");
  const uploadedCues: EventSfxCue[] = [];
  for (const cue of files.sfxCues) {
    if (cue.url && !cue.url.startsWith("http") && !(state.ownedMontage && parseOwnedMontageSource(cue.url))) {
      const uploaded = await upload(`${cue.id}.mp3`, await readFile(cue.url), "audio/mpeg");
      uploadedCues.push({ ...cue, url: uploaded.url });
    } else {
      uploadedCues.push(cue);
    }
  }
  let standaloneMusicUrl = files.standaloneMusicUrl;
  if (standaloneMusicUrl && !standaloneMusicUrl.startsWith("http") && !(state.ownedMontage && parseOwnedMontageSource(standaloneMusicUrl))) {
    standaloneMusicUrl = (await upload("standalone-music.mp3", await readFile(standaloneMusicUrl), "audio/mpeg")).url;
  }
  const next: LiveProductionState = {
    ...state,
    status: previewKind === "storyboard" ? "awaiting_first_approval" : "awaiting_final_approval",
    error: undefined,
    previewKind,
    previewVersion: versionNumber,
    internalQcPassed: false,
    firstApproval: previewKind === "storyboard" ? null : state.firstApproval ?? null,
    finalApproval: null,
    savedForLater: false,
    shots: revision || state.ownedMontage ? files.shots : adaptLiveShotDurations((() => {
      const planned = state.quoteHash.startsWith("products-") ? state : planLiveShots({ messages: state.messages, title: state.title });
      const sameBoard = planned.shots.length === state.shots.length && planned.shots.every((shot, index) => shot.id === state.shots[index]?.id);
      return state.shots.map((shot) => {
        const match = planned.shots.find((item) => item.id === shot.id);
        return sameBoard && match ? { ...shot, seconds: match.seconds } : shot;
      });
    })()),
    masterUrl: master.url,
    brandedUrl: branded.url,
    posterUrl: poster.url,
    audioMasterUrl: audio.url,
    srtUrl: srt.url,
    vttUrl: vtt.url,
    subtitledUrl: subtitled.url,
    dialogueStemUrl: dialogueStem.url,
    commercialStemUrl: commercialStem.url,
    sfxStemUrl: sfxStem.url,
    standaloneUrl: standalone.url,
    fullUrl: full.url,
    tiktokUrl: master.url,
    endCard: files.endCard,
    ...(state.ownedMontage ? { localEndCardSeconds: files.endCardSeconds, audioLayers: { ...files.audioLayers, cues: uploadedCues } } : {}),
    commercialText: files.commercialText,
    sfxCues: uploadedCues,
    standaloneMusicUrl,
    srt: files.srt,
    durationSeconds: files.durationSeconds,
    exportMeasurements: { montageMs, verificationMs, storageMs: Math.round(performance.now() - storageStart),
      sourceDownloadMs: Math.round(sourceDownload + (initial?.sourceDownloadMs ?? 0)),
      ...(initial ? { sourcePreparationMs: initial.sourcePreparationMs } : {}) },
    qcNeedsReview: true,
  };
  const qcFlags = resolveInternalQcFlags({ hasFail: false, needsHuman: true, mandatoryOpen: true });
  next.internalQcPassed = qcFlags.internalQcPassed;
  next.qcNeedsReview = qcFlags.qcNeedsReview;
  if (commercialChangeRestartsMusic() || dialogueChangeMovesMusicPlayhead()) {
    throw new Error("MUSIC_PLAYHEAD_MUST_STAY");
  }
  const exportQc = finalExportQc({
    hasDialogue: state.shots.some((shot) => Boolean(shot.speechUrl || shot.speech)),
    dialogueRequired: state.shots.some((shot) => Boolean(shot.speech)),
    hasMusic: Boolean(standalone.url),
    hasSubtitles: Boolean(srt.url && subtitled.url),
    hasBranding: Boolean(branded.url),
    hasEndCard: files.endCard,
    hasFinalPose: state.shots.some((shot) => shot.id.includes("final-pose")) || Boolean(state.shots.at(-1) && !state.shots.at(-1)?.speech && !state.shots.at(-1)?.lipsync),
    finalPoseRequired: /alles uit eigen tuin|onder de lampen|dennenboom|episode 3|aflevering 3/i.test(state.title) && (Boolean((state.seriesIdentity as { finalPose?: { enabled?: boolean } } | undefined)?.finalPose?.enabled) || state.shots.some((shot) => shot.id.includes("final-pose"))),
    musicOverDialogue: false,
    measuredExportAudio: true,
    musicSamples: null,
    expectedMusicWindows: null,
    spliceTimes: null,
    musicFingerprints: null,
    commercialSentences: null,
    clickCount: null,
    unintendedSilenceCount: files.unexpectedSilenceCount,
    textOverlapCount: files.textOverlapCount,
    voiceOverlapCount: files.voiceOverlapCount,
    commercialCards: files.commercialCards,
    commercial: {
      commercialSpeaker: state.shots.find((shot) => isCommercialSpeaker(shot.speaker))?.speaker ?? null,
      commercialVoiceId: state.shots.find((shot) => isCommercialSpeaker(shot.speaker))?.voiceId ?? null,
      commercialLipsync: state.shots.some((shot) => isCommercialSpeaker(shot.speaker) && shot.lipsync),
      visibleCommercialSpeaker: state.shots.some((shot) => isCommercialSpeaker(shot.speaker) && shot.lipsync),
      commercialSeconds: null,
      commercialMessageCount: state.shots.filter((shot) => isCommercialSpeaker(shot.speaker)).length,
      textOverlapCount: files.textOverlapCount ?? null,
      voiceOverlapCount: files.voiceOverlapCount ?? null,
      endCardCount: files.endCard ? 1 : 0,
      previousDuration: null,
      nextDuration: files.durationSeconds,
      audioVideoDriftSeconds: null,
      speakerLipsyncMismatch: null,
    },
  });
  if (!customerDeliveryAllowed(exportQc)) {
    const failed = exportQc.filter((finding) => finding.verdict === "fail").map((finding) => finding.id).join(",");
    throw new Error(failed ? `FINAL_QC_FAILED:${failed}` : "FINAL_QC_FAILED");
  }
  const delivery = defaultLiveDeliveryRequest({
    hasDialogue: state.shots.some((shot) => Boolean(shot.speech)),
    hasCommercial: state.shots.some((shot) => shot.speaker === "Emma"),
    branding: true,
  });
  const missing = liveDeliveryMissing(delivery, {
    masterUrl: master.url,
    standaloneUrl: standalone.url,
    brandedUrl: branded.url,
    subtitledUrl: subtitled.url,
    srtUrl: srt.url,
    fullUrl: full.url,
    endCard: files.endCard,
    commercialText: files.commercialText,
  });
  if (!liveDeliveryComplete(delivery, {
    masterUrl: master.url,
    standaloneUrl: standalone.url,
    brandedUrl: branded.url,
    subtitledUrl: subtitled.url,
    srtUrl: srt.url,
    fullUrl: full.url,
    endCard: files.endCard,
    commercialText: files.commercialText,
  })) {
    throw new Error(`DELIVERY_INCOMPLETE_${missing.join("_")}`);
  }
  const editableTimeline = liveMontageTimelineSnapshot({
    ...next, shots: files.shots, localEndCardSeconds: files.endCardSeconds, audioLayers: { ...files.audioLayers, cues: uploadedCues },
  });
  if (initial || (revision && revisionSource)) {
    const settings = { ...settingsRecord(revisionSource?.settingsSnapshot),
      liveMasterUrl: full.url, importedMasterUrl: full.url, tiktokExportUrl: master.url, brandedUrl: branded.url,
      fullUrl: full.url, standaloneUrl: standalone.url, subtitledUrl: subtitled.url, posterUrl: poster.url,
      srtUrl: srt.url, vttUrl: vtt.url, audioMasterUrl: audio.url, dialogueStemUrl: dialogueStem.url,
      commercialStemUrl: commercialStem.url, sfxStemUrl: sfxStem.url, standaloneMusicUrl: standaloneMusicUrl ?? null,
      sfxCues: uploadedCues, durationSeconds: files.durationSeconds, qcNeedsReview: true, exportMeasurements: next.exportMeasurements,
      editableTimeline, width: 1080, height: 1920, endCard: files.endCard, commercialText: files.commercialText,
    };
    await prisma.$transaction(async (tx) => {
      const locked = await tx.animationProject.updateMany({
        where: { id: project.id, ownerId: input.userId, updatedAt: project.updatedAt },
        data: { status: next.status, ...(initial ? { title: state.title } : {}), studioHandoffJson: { ...settingsRecord(project.studioHandoffJson),
          liveProduction: next, importedMasterUrl: full.url, importedPosterUrl: poster.url, liveMasterUrl: full.url,
        } as Prisma.InputJsonValue },
      });
      if (locked.count !== 1) throw new Error("STALE_REVIEW_VERSION");
      if (revisionSource && currentVersion) await tx.projectRenderVersion.update({ where: { id: currentVersion.id }, data: { isDefault: false } });
      if (initial) {
        const assetIds = [...new Set([...initial.files.keys()].map((reference) => parseOwnedMontageSource(reference)!.assetId))];
        const lockedSources = await tx.studioLibraryAsset.updateMany({
          where: { id: { in: assetIds }, ownerId: input.userId, deletedAt: null, status: { not: "deleted" } },
          data: { usageCount: { increment: 1 } },
        });
        if (lockedSources.count !== assetIds.length) throw new Error("MONTAGE_SOURCE_UNAVAILABLE");
        await tx.studioAssetUsageEvent.createMany({
          data: assetIds.map((assetId) => ({ assetId, entityType: "animation_project", entityId: project.id, entityName: state.title })),
        });
      }
      const finalVideoUrl = `/api/studio/creative-production/media?projectId=${project.id}&version=${versionNumber}`;
      await tx.projectRenderVersion.create({ data: {
        projectId: project.id, renderVersionNumber: versionNumber, kind: initial ? "initial" : "revision", status: "completed", isDefault: true,
        createdFromRenderId: revisionSource?.id, sourceImageSetId: project.id,
        finalVideoUrl, cleanVideoUrl: `${finalVideoUrl}&clean=1`,
        promptSnapshot: { live: true, quoteHash: state.quoteHash },
        storyboardSnapshot: { title: state.title, shots: state.shots.map((shot) => shot.id) },
        settingsSnapshot: settings as Prisma.InputJsonValue,
        versionNote: editWork ? "Revisie uit de productie-editor" : revisionEdit ? liveTimelineEditSummary(revisionEdit) : "Bewerkbare montage uit eigen media", completedAt: new Date(),
      } });
      await input.progress?.saved(tx, versionNumber, next.exportMeasurements!);
    });
    durableSaved = true;
    return next;
  }
  const existingSameQuote = input.forceNewVersion ? undefined : latestVersions.find((row) => {
    const snapshot = row.promptSnapshot as { quoteHash?: string } | null;
    return snapshot?.quoteHash === state.quoteHash && row.renderVersionNumber === latestVersionNumber;
  });
  const existing = existingSameQuote ?? (!input.forceNewVersion && versionNumber === 1 ? latestVersions.find((row) => row.renderVersionNumber === 1) : undefined);
  if (!existing) {
    if (latestVersions.length > 0) {
      await prisma.projectRenderVersion.updateMany({
        where: { projectId: project.id },
        data: { isDefault: false },
      });
    }
    await prisma.projectRenderVersion.create({
      data: {
        projectId: project.id,
        renderVersionNumber: versionNumber,
        kind: versionNumber === 1 ? "initial" : "revision",
        status: "completed",
        sourceImageSetId: project.id,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=${versionNumber}`,
        cleanVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=${versionNumber}&clean=1`,
        promptSnapshot: { live: true, quoteHash: state.quoteHash },
        storyboardSnapshot: { title: state.title, shots: state.shots.map((shot) => shot.id) },
        settingsSnapshot: {
          liveMasterUrl: full.url,
          brandedUrl: branded.url,
          importedMasterUrl: full.url,
          tiktokExportUrl: master.url,
          durationSeconds: files.durationSeconds,
          width: 1080,
          height: 1920,
          srtUrl: srt.url,
          vttUrl: vtt.url,
          audioMasterUrl: audio.url,
          subtitledUrl: subtitled.url,
          dialogueStemUrl: dialogueStem.url,
          commercialStemUrl: commercialStem.url,
          sfxStemUrl: sfxStem.url,
          standaloneUrl: standalone.url,
          fullUrl: full.url,
          posterUrl: poster.url,
          endCard: files.endCard,
          commercialText: files.commercialText,
          qcNeedsReview: true,
          sfxCues: uploadedCues,
          standaloneMusicUrl: standaloneMusicUrl ?? null,
          editableTimeline,
        },
        versionNote: input.versionNote ?? (versionNumber === 1 ? "Live klantproductie" : "Nieuwe live klantproductie"),
        completedAt: new Date(),
      },
    }).catch(async (error: unknown) => {
      const code = error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code) : "";
      if (code !== "P2002") throw error;
      const raced = await prisma.projectRenderVersion.findFirst({
        where: { projectId: project.id, renderVersionNumber: versionNumber },
        select: { id: true, promptSnapshot: true },
      });
      const racedQuote = raced?.promptSnapshot && typeof raced.promptSnapshot === "object"
        ? (raced.promptSnapshot as { quoteHash?: string }).quoteHash
        : null;
      if (!raced || racedQuote !== state.quoteHash) throw error;
      await prisma.projectRenderVersion.update({
        where: { id: raced.id },
        data: {
          settingsSnapshot: {
            liveMasterUrl: full.url,
            brandedUrl: branded.url,
            importedMasterUrl: full.url,
            tiktokExportUrl: master.url,
            durationSeconds: files.durationSeconds,
            width: 1080,
            height: 1920,
            srtUrl: srt.url,
            vttUrl: vtt.url,
            audioMasterUrl: audio.url,
            subtitledUrl: subtitled.url,
            dialogueStemUrl: dialogueStem.url,
            commercialStemUrl: commercialStem.url,
            sfxStemUrl: sfxStem.url,
            standaloneUrl: standalone.url,
            fullUrl: full.url,
            posterUrl: poster.url,
            endCard: files.endCard,
            commercialText: files.commercialText,
            qcNeedsReview: true,
            sfxCues: uploadedCues,
            standaloneMusicUrl: standaloneMusicUrl ?? null,
            editableTimeline,
          },
          completedAt: new Date(),
        },
      });
    });
  } else {
    await prisma.projectRenderVersion.update({
      where: { id: existing.id },
      data: {
        settingsSnapshot: {
          liveMasterUrl: full.url,
          brandedUrl: branded.url,
          importedMasterUrl: full.url,
          tiktokExportUrl: master.url,
          durationSeconds: files.durationSeconds,
          width: 1080,
          height: 1920,
          srtUrl: srt.url,
          vttUrl: vtt.url,
          audioMasterUrl: audio.url,
          subtitledUrl: subtitled.url,
          dialogueStemUrl: dialogueStem.url,
          commercialStemUrl: commercialStem.url,
          sfxStemUrl: sfxStem.url,
          standaloneUrl: standalone.url,
          fullUrl: full.url,
          posterUrl: poster.url,
          endCard: files.endCard,
          commercialText: files.commercialText,
          qcNeedsReview: true,
          sfxCues: uploadedCues,
          standaloneMusicUrl: standaloneMusicUrl ?? null,
          editableTimeline,
        },
        completedAt: new Date(),
      },
    });
  }
  await saveLiveProductionState(project.id, next, {
    importedMasterUrl: full.url,
    importedPosterUrl: poster.url,
    liveMasterUrl: full.url,
  });
  durableSaved = true;
  return next;
  } finally {
    await cleanupJobTempDir({
      dir,
      durableResultsSaved: durableSaved,
      durableResultsChecked: durableSaved,
    }).catch(() => undefined);
    if (!durableSaved) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function restoreCompletedStoryboardPreview(input: { userId: string; projectId: string }): Promise<LiveProductionState | null> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: {
      id: true,
      studioHandoffJson: true,
      renderVersions: {
        orderBy: { renderVersionNumber: "desc" },
        select: { renderVersionNumber: true, status: true, promptSnapshot: true, storyboardSnapshot: true, settingsSnapshot: true },
      },
    },
  });
  if (!project) return null;
  const state = readLiveProductionState(project.studioHandoffJson);
  if (!state || state.firstApproval?.approvedAt || state.shots.some((shot) => shot.motionUrl)) return null;
  const version = project.renderVersions.find((row) => {
    const prompt = settingsRecord(row.promptSnapshot);
    const board = settingsRecord(row.storyboardSnapshot);
    const settings = settingsRecord(row.settingsSnapshot);
    const shots = Array.isArray(board.shots) ? board.shots : [];
    return row.status === "completed"
      && prompt.quoteHash === state.quoteHash
      && Boolean(stringUrl(settings.fullUrl))
      && shots.length === state.shots.length
      && shots.every((id, index) => id === state.shots[index]?.id);
  });
  if (!version) return null;
  const settings = settingsRecord(version.settingsSnapshot);
  const fullUrl = stringUrl(settings.fullUrl);
  if (!fullUrl) return null;
  const savedCues = Array.isArray(settings.sfxCues) ? settings.sfxCues as EventSfxCue[] : state.sfxCues;
  const next: LiveProductionState = {
    ...state,
    status: "awaiting_first_approval",
    error: undefined,
    previewKind: "storyboard",
    previewVersion: version.renderVersionNumber,
    masterUrl: stringUrl(settings.tiktokExportUrl) ?? fullUrl,
    brandedUrl: stringUrl(settings.brandedUrl),
    posterUrl: stringUrl(settings.posterUrl),
    audioMasterUrl: stringUrl(settings.audioMasterUrl),
    srtUrl: stringUrl(settings.srtUrl),
    vttUrl: stringUrl(settings.vttUrl),
    subtitledUrl: stringUrl(settings.subtitledUrl),
    dialogueStemUrl: stringUrl(settings.dialogueStemUrl),
    commercialStemUrl: stringUrl(settings.commercialStemUrl),
    sfxStemUrl: stringUrl(settings.sfxStemUrl),
    standaloneUrl: stringUrl(settings.standaloneUrl),
    fullUrl,
    tiktokUrl: stringUrl(settings.tiktokExportUrl) ?? fullUrl,
    durationSeconds: typeof settings.durationSeconds === "number" ? settings.durationSeconds : state.durationSeconds,
    sfxCues: savedCues,
    standaloneMusicUrl: stringUrl(settings.standaloneMusicUrl) ?? state.standaloneMusicUrl,
    qcNeedsReview: true,
    internalQcPassed: false,
    firstApproval: null,
  };
  await restoreUploadedSfxCueUrls(next, next.sfxCues ?? []);
  await saveLiveProductionState(project.id, next, {
    importedMasterUrl: fullUrl,
    importedPosterUrl: next.posterUrl,
    liveMasterUrl: fullUrl,
  });
  return next;
}
