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
import { planLiveShots, type LiveShot } from "@/lib/studio-live-shot-plan";
import { cueStartSeconds, type EventSfxCue } from "@/lib/studio-event-sfx";
import { defaultAudioLayers, type AudioLayerState } from "@/lib/studio-audio-layers";
import { generateElevenLabsMusic, generateElevenLabsSfx } from "@/lib/elevenlabs-music-sfx";
import { musicRightsFor } from "@/lib/studio-music-rights";
import type { SelectedMusic } from "@/lib/studio-selected-music";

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
  subtitledUrl?: string;
  dialogueStemUrl?: string;
  commercialStemUrl?: string;
  sfxStemUrl?: string;
  standaloneUrl?: string;
  tiktokUrl?: string;
  sfxCues?: EventSfxCue[];
  audioLayers?: AudioLayerState;
  music?: SelectedMusic | null;
  standaloneMusicUrl?: string;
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
  const next = shots.map((shot) => {
    const spoken = shot.speechSeconds && shot.speechSeconds > 0 ? Math.ceil(shot.speechSeconds) : 0;
    return { ...shot, seconds: Math.min(16, Math.max(1, Math.round(shot.seconds), spoken)) };
  });
  const emma = next.find((shot) => shot.speaker === "Emma" && shot.speechSeconds);
  if (emma?.speechSeconds) {
    const commercial = next.filter((shot) => shot.offScreen);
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
  else args.push("-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo");
  const audioIndex = useMotionTail ? 2 : 1;
  const scale = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,setsar=1";
  const videoFilter = useMotionTail
    ? `[0:v]${scale},trim=duration=${sourceSeconds},setpts=PTS-STARTPTS[v0];[1:v]${scale},trim=start=${sourceSeconds}:duration=${Math.max(0.04, input.duration - sourceSeconds)},setpts=PTS-STARTPTS[v1];[v0][v1]concat=n=2:v=1:a=0,trim=duration=${input.duration},setpts=PTS-STARTPTS[vsrc]`
    : `[0:v]${scale},trim=duration=${Math.max(sourceSeconds, 0.04)},setpts=PTS-STARTPTS[vsrc]`;
  const timed = slow > 1.01
    ? `[vsrc]setpts=${slow.toFixed(4)}*PTS,fps=24,trim=duration=${input.duration},setpts=PTS-STARTPTS[v]`
    : `[vsrc]fps=24,tpad=stop_mode=clone:stop_duration=0.12,trim=duration=${input.duration},setpts=PTS-STARTPTS[v]`;
  args.push(
    "-filter_complex",
    `${videoFilter};${timed};[${audioIndex}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${input.duration},asetpts=PTS-STARTPTS[a]`,
    "-map", "[v]",
    "-map", "[a]",
    "-t", String(input.duration),
    "-r", "24",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-ar", "44100",
    "-ac", "2",
    input.outputPath,
  );
  await run(input.ffmpegPath, args);
}

async function montage(state: LiveProductionState, dir: string): Promise<{
  master: string;
  branded: string;
  poster: string;
  audio: string;
  subtitled: string;
  dialogueStem: string;
  commercialStem: string;
  sfxStem: string;
  standalone: string;
  srt: string;
  durationSeconds: number;
  sfxCues: EventSfxCue[];
  standaloneMusicUrl?: string;
}> {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  for (const shot of state.shots) {
    if (!shot.speechUrl) continue;
    const audio = path.join(dir, `${shot.id}-probe.mp3`);
    await writeFile(audio, await download(shot.speechUrl));
    if (bins.ffprobeExists) shot.speechSeconds = await probeSeconds(bins.ffprobePath, audio);
  }
  const planned = planLiveShots({ messages: state.messages, title: state.title });
  const sameBoard = planned.shots.length === state.shots.length && planned.shots.every((shot, index) => shot.id === state.shots[index]?.id);
  const plannedSeconds = new Map(planned.shots.map((shot) => [shot.id, shot.seconds]));
  const restored = state.shots.map((shot) => ({ ...shot, seconds: sameBoard ? (plannedSeconds.get(shot.id) ?? shot.seconds) : shot.seconds }));
  const shots = adaptLiveShotDurations(restored);
  const clips: string[] = [];
  const dialogueClips: string[] = [];
  let cursor = 0;
  let commercialStart = 0;
  const srt: string[] = [];
  let emmaSpeech: string | null = null;
  let emmaSeconds = 0;
  let emmaSubtitle: string | null = null;
  for (const shot of shots) {
    const sourceUrl = shot.lipsyncUrl || shot.motionUrl;
    if (!sourceUrl) throw new Error("SHOT_MEDIA_MISSING");
    const clip = path.join(dir, `${shot.id}.mp4`);
    await writeFile(clip, await download(sourceUrl));
    let motionPath: string | null = null;
    if (shot.lipsyncUrl && shot.motionUrl && shot.motionUrl !== shot.lipsyncUrl) {
      motionPath = path.join(dir, `${shot.id}-motion.mp4`);
      await writeFile(motionPath, await download(shot.motionUrl));
    }
    const duration = shot.seconds;
    const isEmma = shot.speaker === "Emma" && Boolean(shot.speechUrl);
    let speechPath: string | null = null;
    if (shot.speechUrl && !isEmma) {
      speechPath = path.join(dir, `${shot.id}.mp3`);
      await writeFile(speechPath, await download(shot.speechUrl));
    }
    if (isEmma && shot.speechUrl) {
      emmaSpeech = path.join(dir, "emma-vo.mp3");
      await writeFile(emmaSpeech, await download(shot.speechUrl));
      emmaSeconds = shot.speechSeconds || duration;
      emmaSubtitle = shot.subtitle;
      commercialStart = cursor;
    }
    const trimmed = path.join(dir, `${shot.id}-trim.mp4`);
    await renderTimedClip({
      ffmpegPath: bins.ffmpegPath,
      ffprobePath: bins.ffprobePath,
      videoPath: clip,
      motionPath,
      audioPath: speechPath,
      duration,
      outputPath: trimmed,
    });
    clips.push(trimmed);
    const dialogueOnly = path.join(dir, `${shot.id}-dialogue.m4a`);
    await run(bins.ffmpegPath, ["-y", "-i", trimmed, "-vn", "-c:a", "aac", dialogueOnly]);
    dialogueClips.push(dialogueOnly);
    if (shot.subtitle && !isEmma && shot.speaker) {
      srt.push(`${srt.length + 1}\n${stamp(cursor)} --> ${stamp(cursor + duration)}\n${shot.subtitle}\n`);
    }
    cursor += duration;
  }
  if (emmaSubtitle) {
    srt.push(`${srt.length + 1}\n${stamp(commercialStart)} --> ${stamp(Math.min(cursor, commercialStart + emmaSeconds))}\n${emmaSubtitle}\n`);
  }
  if (srt.some((line) => /\b(wietplant|cannabis)\b/i.test(line))) {
    throw new Error("FORBIDDEN_SUBTITLE_WORD");
  }
  const list = path.join(dir, "concat.txt");
  await writeFile(list, clips.map((file) => `file '${file}'`).join("\n"));
  const concat = path.join(dir, "concat.mp4");
  await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "44100", "-ac", "2", concat]);
  const spoken = path.join(dir, "spoken.mp4");
  if (emmaSpeech) {
    const delayMs = Math.round(commercialStart * 1000);
    await run(bins.ffmpegPath, [
      "-y", "-i", concat, "-i", emmaSpeech,
      "-filter_complex", `[1:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${delayMs}|${delayMs},apad[vo];[0:a][vo]amix=inputs=2:duration=first:dropout_transition=0[a]`,
      "-map", "0:v", "-map", "[a]",
      "-c:v", "copy", "-c:a", "aac", "-ar", "44100", "-ac", "2",
      "-t", String(cursor),
      spoken,
    ]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-i", concat, "-c", "copy", spoken]);
  }
  const plannedCues = state.sfxCues?.length ? state.sfxCues : planLiveShots({ messages: state.messages, title: state.title }).sfxCues ?? [];
  const layers = state.audioLayers ?? defaultAudioLayers(plannedCues);
  const resolvedCues: EventSfxCue[] = [];
  for (const cue of plannedCues) {
    if (cue.url) {
      resolvedCues.push(cue);
      continue;
    }
    const generated = await generateElevenLabsSfx({ prompt: sfxPrompt(cue), durationSeconds: cue.durationSeconds });
    const cuePath = path.join(dir, `${cue.id}.mp3`);
    await writeFile(cuePath, generated.audioBuffer);
    resolvedCues.push({ ...cue, url: cuePath });
  }
  const shotStarts = new Map<string, { start: number; seconds: number; speechSeconds: number | null }>();
  let walk = 0;
  for (const shot of shots) {
    shotStarts.set(shot.id, { start: walk, seconds: shot.seconds, speechSeconds: shot.speechSeconds ?? null });
    walk += shot.seconds;
  }
  const sfxStem = path.join(dir, "sfx-stem.m4a");
  const master = path.join(dir, "master.mp4");
  if (resolvedCues.length) {
    const inputs = ["-y", "-i", spoken];
    const filters: string[] = [];
    resolvedCues.forEach((cue, index) => {
      inputs.push("-i", cue.url!);
      const timing = shotStarts.get(cue.shotId);
      const start = timing ? cueStartSeconds({ shotStart: timing.start, shotSeconds: timing.seconds, speechSeconds: timing.speechSeconds, cue }) : cue.offsetSeconds;
      const delayMs = Math.round(start * 1000);
      filters.push(`[${index + 1}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${(cue.volume * layers.sfxVolume).toFixed(3)},adelay=${delayMs}|${delayMs}[s${index}]`);
    });
    const mixInputs = resolvedCues.map((_, index) => `[s${index}]`).join("");
    filters.push(`[0:a]volume=${layers.dialogueVolume.toFixed(3)}[dlg]`);
    filters.push(`[dlg]${mixInputs}amix=inputs=${resolvedCues.length + 1}:duration=first:dropout_transition=0:normalize=0[a]`);
    await run(bins.ffmpegPath, [
      ...inputs,
      "-filter_complex", filters.join(";"),
      "-map", "0:v", "-map", "[a]",
      "-c:v", "copy", "-c:a", "aac", "-ar", "44100", "-ac", "2",
      "-t", String(cursor),
      master,
    ]);
    const sfxOnly = ["-y"];
    const sfxFilters: string[] = [];
    resolvedCues.forEach((cue, index) => {
      sfxOnly.push("-i", cue.url!);
      const timing = shotStarts.get(cue.shotId);
      const start = timing ? cueStartSeconds({ shotStart: timing.start, shotSeconds: timing.seconds, speechSeconds: timing.speechSeconds, cue }) : cue.offsetSeconds;
      sfxFilters.push(`[${index}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${cue.volume.toFixed(3)},adelay=${Math.round(start * 1000)}|${Math.round(start * 1000)},apad,atrim=duration=${cursor}[s${index}]`);
    });
    sfxFilters.push(`${resolvedCues.map((_, index) => `[s${index}]`).join("")}amix=inputs=${resolvedCues.length}:duration=longest:dropout_transition=0:normalize=0[sfx]`);
    await run(bins.ffmpegPath, [...sfxOnly, "-filter_complex", sfxFilters.join(";"), "-map", "[sfx]", "-c:a", "aac", "-t", String(cursor), sfxStem]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-i", spoken, "-c", "copy", master]);
    await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", String(cursor), "-c:a", "aac", sfxStem]);
  }
  const standalone = path.join(dir, "standalone.mp4");
  let standaloneMusicUrl = state.standaloneMusicUrl;
  const musicSource = state.music?.source ?? "tiktok_cml";
  if (!musicRightsFor(musicSource).bakeIntoDownloadableMp4) {
    if (!standaloneMusicUrl) {
      const music = await generateElevenLabsMusic({
        prompt: "Instrumental reggae Christmas groove, warm offbeat guitar, light drums, festive and relaxed, no vocals, no cartoon stingers",
        durationSeconds: Math.max(22, Math.ceil(cursor)),
        instrumental: true,
      });
      const musicPath = path.join(dir, "standalone-music.mp3");
      await writeFile(musicPath, music.audioBuffer);
      standaloneMusicUrl = musicPath;
    }
    const musicInput = standaloneMusicUrl.startsWith("http") ? path.join(dir, "standalone-music-dl.mp3") : standaloneMusicUrl;
    if (standaloneMusicUrl.startsWith("http")) await writeFile(musicInput, await download(standaloneMusicUrl));
    await run(bins.ffmpegPath, [
      "-y", "-i", master, "-i", musicInput,
      "-filter_complex", `[1:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${layers.standaloneMusicVolume.toFixed(3)},apad[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]`,
      "-map", "0:v", "-map", "[a]",
      "-c:v", "copy", "-c:a", "aac", "-ar", "44100", "-ac", "2",
      "-t", String(cursor),
      standalone,
    ]);
  } else if (state.music?.previewUrl && musicRightsFor(musicSource).bakeIntoDownloadableMp4) {
    await run(bins.ffmpegPath, ["-y", "-i", master, "-c", "copy", standalone]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-i", master, "-c", "copy", standalone]);
  }
  const branded = path.join(dir, "branded.mp4");
  await run(bins.ffmpegPath, ["-y", "-i", standalone, "-vf", "drawtext=text='Gemaakt met HomeCheff Studio':x=36:y=48:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.35", "-c:a", "copy", branded]);
  const poster = path.join(dir, "cover.jpg");
  await run(bins.ffmpegPath, ["-y", "-ss", "1", "-i", master, "-frames:v", "1", "-q:v", "3", poster]);
  const audio = path.join(dir, "audio-master.m4a");
  await run(bins.ffmpegPath, ["-y", "-i", standalone, "-vn", "-c:a", "aac", audio]);
  const srtPath = path.join(dir, "dialogue.srt");
  await writeFile(srtPath, srt.join("\n"));
  const subtitled = path.join(dir, "subtitled.mp4");
  await run(bins.ffmpegPath, ["-y", "-i", standalone, "-vf", `subtitles=${srtPath}:force_style='Fontsize=18,Alignment=2,MarginV=80'`, "-c:a", "copy", subtitled]);
  const dialogueList = path.join(dir, "dialogue-concat.txt");
  await writeFile(dialogueList, dialogueClips.map((file) => `file '${file}'`).join("\n"));
  const dialogueStem = path.join(dir, "dialogue-stem.m4a");
  await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", dialogueList, "-c:a", "aac", dialogueStem]);
  const commercialStem = path.join(dir, "commercial-stem.m4a");
  if (emmaSpeech) {
    await run(bins.ffmpegPath, ["-y", "-i", emmaSpeech, "-c:a", "aac", commercialStem]);
  } else {
    await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "1", "-c:a", "aac", commercialStem]);
  }
  return { master, branded, poster, audio, subtitled, dialogueStem, commercialStem, sfxStem, standalone, srt: srt.join("\n"), durationSeconds: cursor, sfxCues: resolvedCues, standaloneMusicUrl };
}

function sfxPrompt(cue: EventSfxCue): string {
  if (cue.family === "christmas_bell" && cue.pitch === "high") return "One bright high Christmas bell ding, clean musical, short natural decay, no melody, no voice";
  if (cue.family === "christmas_bell") return "One clearly lower longer warm Christmas bell dong, low pitch around 500 Hz, same family as a high Christmas bell, warm decay, no bright high ding, no voice";
  if (cue.family === "reggae_drumfill") return "Short subtle reggae drum fill, two muted percussion hits then a light rimshot, no laugh track, no explosion, no voice";
  if (cue.family === "chew") return "Subtle natural chewing of fried dough, quiet close mouth sounds, no speech";
  return cue.label;
}

export async function finishLiveMontage(input: { userId: string; projectId: string; force?: boolean }): Promise<LiveProductionState> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: { id: true, ownerId: true, studioHandoffJson: true, renderVersions: { select: { id: true, renderVersionNumber: true, promptSnapshot: true } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const state = readLiveProductionState(project.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  const handoffMusic = project.studioHandoffJson && typeof project.studioHandoffJson === "object"
    ? (project.studioHandoffJson as { music?: SelectedMusic }).music ?? null
    : null;
  if (handoffMusic && !state.music) state.music = handoffMusic;
  if (!input.force && state.status === "completed" && state.masterUrl) return state;
  const dir = await mkdtemp(path.join(tmpdir(), "hc-live-"));
  const files = await montage(state, dir);
  const nextVersion = Math.max(0, ...project.renderVersions.map((row) => row.renderVersionNumber)) + (project.renderVersions.some((row) => {
    const snapshot = row.promptSnapshot as { quoteHash?: string } | null;
    return snapshot?.quoteHash === state.quoteHash;
  }) ? 0 : 1);
  const versionNumber = Math.max(1, nextVersion || 1);
  const prefix = versionNumber > 1 ? `v${versionNumber}-` : "";
  const upload = async (name: string, body: Buffer | string, contentType: string) => uploadPublicBlob({
    pathname: `studio/${project.ownerId}/live/${project.id}/${prefix}${name}`,
    body,
    contentType,
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-export", provider: "vercel_blob" },
  });
  const master = await upload("master.mp4", await readFile(files.master), "video/mp4");
  const branded = await upload("branded.mp4", await readFile(files.branded), "video/mp4");
  const poster = await upload("cover.jpg", await readFile(files.poster), "image/jpeg");
  const audio = await upload("audio-master.m4a", await readFile(files.audio), "audio/mp4");
  const srt = await upload("dialogue.srt", files.srt, "application/x-subrip");
  const subtitled = await upload("subtitled.mp4", await readFile(files.subtitled), "video/mp4");
  const dialogueStem = await upload("dialogue-stem.m4a", await readFile(files.dialogueStem), "audio/mp4");
  const commercialStem = await upload("commercial-stem.m4a", await readFile(files.commercialStem), "audio/mp4");
  const sfxStem = await upload("sfx-stem.m4a", await readFile(files.sfxStem), "audio/mp4");
  const standalone = await upload("standalone.mp4", await readFile(files.standalone), "video/mp4");
  const uploadedCues: EventSfxCue[] = [];
  for (const cue of files.sfxCues) {
    if (cue.url && !cue.url.startsWith("http")) {
      const uploaded = await upload(`${cue.id}.mp3`, await readFile(cue.url), "audio/mpeg");
      uploadedCues.push({ ...cue, url: uploaded.url });
    } else {
      uploadedCues.push(cue);
    }
  }
  let standaloneMusicUrl = files.standaloneMusicUrl;
  if (standaloneMusicUrl && !standaloneMusicUrl.startsWith("http")) {
    standaloneMusicUrl = (await upload("standalone-music.mp3", await readFile(standaloneMusicUrl), "audio/mpeg")).url;
  }
  const next: LiveProductionState = {
    ...state,
    status: "completed",
    shots: adaptLiveShotDurations((() => {
      const planned = planLiveShots({ messages: state.messages, title: state.title });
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
    subtitledUrl: subtitled.url,
    dialogueStemUrl: dialogueStem.url,
    commercialStemUrl: commercialStem.url,
    sfxStemUrl: sfxStem.url,
    standaloneUrl: standalone.url,
    tiktokUrl: master.url,
    sfxCues: uploadedCues,
    standaloneMusicUrl,
    srt: files.srt,
    durationSeconds: files.durationSeconds,
  };
  const existingSameQuote = project.renderVersions.find((row) => {
    const snapshot = row.promptSnapshot as { quoteHash?: string } | null;
    return snapshot?.quoteHash === state.quoteHash;
  });
  const existing = existingSameQuote ?? (versionNumber === 1 ? project.renderVersions.find((row) => row.renderVersionNumber === 1) : undefined);
  if (!existing) {
    if (project.renderVersions.length > 0) {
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
          liveMasterUrl: standalone.url,
          brandedUrl: branded.url,
          importedMasterUrl: standalone.url,
          tiktokExportUrl: master.url,
          durationSeconds: files.durationSeconds,
          width: 1080,
          height: 1920,
          srtUrl: srt.url,
          audioMasterUrl: audio.url,
          subtitledUrl: subtitled.url,
          dialogueStemUrl: dialogueStem.url,
          commercialStemUrl: commercialStem.url,
          sfxStemUrl: sfxStem.url,
          standaloneUrl: standalone.url,
          posterUrl: poster.url,
        },
        versionNote: versionNumber === 1 ? "Live klantproductie" : "Nieuwe live klantproductie",
        completedAt: new Date(),
      },
    });
  } else {
    await prisma.projectRenderVersion.update({
      where: { id: existing.id },
      data: {
        settingsSnapshot: {
          liveMasterUrl: standalone.url,
          brandedUrl: branded.url,
          importedMasterUrl: standalone.url,
          tiktokExportUrl: master.url,
          durationSeconds: files.durationSeconds,
          width: 1080,
          height: 1920,
          srtUrl: srt.url,
          audioMasterUrl: audio.url,
          subtitledUrl: subtitled.url,
          dialogueStemUrl: dialogueStem.url,
          commercialStemUrl: commercialStem.url,
          sfxStemUrl: sfxStem.url,
          standaloneUrl: standalone.url,
          posterUrl: poster.url,
        },
        completedAt: new Date(),
      },
    });
  }
  await saveLiveProductionState(project.id, next, {
    importedMasterUrl: standalone.url,
    importedPosterUrl: poster.url,
    liveMasterUrl: standalone.url,
  });
  return next;
}
