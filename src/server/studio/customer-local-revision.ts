/**
 * Local customer revision on files the project already has.
 * Picture, voice and music stay the stored sources. The new file is a new mix.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { access, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { prisma } from "@/lib/prisma";
import { planStudioCredit } from "@/lib/studio-credit-badge";
import { fontPixels } from "@/lib/studio-2-text-measure";
import { revisionIdempotencyKey } from "@/lib/studio-customer-edit";
import { resolveConfiguredFontPath } from "@/lib/video-ffmpeg-capability";

type LayerBag = {
  spoken?: string;
  subtitle?: string;
  website?: string;
  picturePath?: string;
  voicePath?: string;
  musicPath?: string;
  separateAudio?: boolean;
  bakedText?: boolean;
  editability?: "full" | "partial" | "flat";
  musicVolume?: number;
  textSize?: number;
  textX?: number;
  textY?: number;
  onscreen?: string;
  logoPath?: string;
  /** Seconds at which a composed end card replaces the corner credit. */
  creditHideAt?: number;
};

type VersionRow = { number: number; path: string; cleanPath?: string; creditPath?: string; versionId?: string };

type Handoff = {
  creativeProduction?: {
    versions?: VersionRow[];
    customerLayers?: LayerBag;
    voicePath?: string;
    musicPath?: string;
    motionPath?: string;
  };
};

export type RevisionRequest = {
  userId: string;
  projectId: string;
  sourceVersionId: string | null;
  instruction: string;
  subtitle: string;
  spoken: string;
  website: string;
  musicVolume: number;
  voiceVolume: number;
  textSize: number;
  textX: number;
  textY: number;
  textColor: string;
  studioCredit: boolean;
  timecode: number | null;
  timecodeEnd: number | null;
  onscreen?: string;
  logoPath?: string;
  cues?: Array<{ text: string; start: number; end: number }>;
  logoSide?: "left" | "right";
};

const flights = new Map<string, Promise<RevisionResult>>();

export type RevisionResult = {
  reused: boolean;
  projectId: string;
  versionId: string;
  versionNumber: number;
  videoUrl: string;
  cleanUrl: string | null;
  downloadUrl: string;
  sourceVersionNumber: number;
};

export function assertLocalTestDatabase(): void {
  let url: URL;
  try {
    url = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new Error("LOCAL_DATABASE_REQUIRED");
  }
  const localHost = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (!localHost || !url.pathname.includes("homecheff_phase4d1")) {
    throw new Error("LOCAL_DATABASE_REQUIRED");
  }
}

function run(command: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFMPEG_TIMEOUT"));
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout = `${stdout}${chunk.toString("utf8")}`.slice(-80_000);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-80_000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function escapeDrawtext(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "'\\''").replace(/%/g, "\\%").replace(/,/g, "\\,");
}

function escapeFont(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "'\\''");
}

async function fontFile(): Promise<string> {
  const candidates = [
    resolveConfiguredFontPath(),
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* The next installed font is tried. */
    }
  }
  throw new Error("FONT_MISSING");
}

async function probe(ffprobe: string, file: string): Promise<{ width: number; height: number; duration: number }> {
  const ran = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-show_entries", "stream=width,height,codec_type", "-of", "json", file], 20_000);
  if (ran.code !== 0) throw new Error("PROBE_FAILED");
  const body = JSON.parse(ran.stdout) as { format?: { duration?: string }; streams?: Array<{ codec_type?: string; width?: number; height?: number }> };
  const video = body.streams?.find((stream) => stream.codec_type === "video");
  const duration = Number(body.format?.duration ?? 0);
  if (!video?.width || !video.height || !(duration > 0.4)) throw new Error("PROBE_FAILED");
  return { width: video.width, height: video.height, duration };
}

function videoFilter(input: {
  font: string;
  width: number;
  height: number;
  duration: number;
  subtitle: string;
  onscreen?: string;
  website: string;
  textSize: number;
  textX: number;
  textY: number;
  textColor: string;
  studioCredit: boolean;
  end: number;
  logoAppearsAt?: number | null;
  cues?: Array<{ text: string; start: number; end: number }>;
}): string {
  const font = escapeFont(input.font);
  const size = Math.max(28, fontPixels(input.textSize, input.width, input.height));
  const color = /^#[0-9a-fA-F]{6}$/.test(input.textColor) || input.textColor === "white" || input.textColor === "black" ? input.textColor : "white";
  const credit = planStudioCredit({
    frameWidth: input.width,
    frameHeight: input.height,
    logoAppearsAt: input.logoAppearsAt != null && input.logoAppearsAt > 0.4 ? input.logoAppearsAt : Math.max(1, input.end - 1.8),
    duration: input.end,
    holdThroughEnd: true,
  });
  const subtitleLimit = input.logoAppearsAt != null && input.logoAppearsAt > 0.6 ? input.logoAppearsAt : input.end - 1.9;
  const subtitleEnd = Math.max(0.6, Math.min(input.end - 0.2, subtitleLimit)).toFixed(2);
  let chain = `[0:v]trim=start=0:end=${input.end.toFixed(3)},setpts=PTS-STARTPTS,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1`;
  const cues = (input.cues ?? []).filter((cue) => cue.text.trim());
  if (cues.length > 0) {
    for (const cue of cues) {
      const start = Math.max(0, cue.start).toFixed(2);
      const stop = Math.max(cue.start + 0.2, Math.min(input.end - 0.05, cue.end)).toFixed(2);
      chain += `,drawtext=fontfile='${font}':text='${escapeDrawtext(cue.text.trim())}':fontsize=${size}:fontcolor=${color}:borderw=2:bordercolor=black:x=(w*${input.textX.toFixed(3)}-text_w/2):y=(h*${input.textY.toFixed(3)}-text_h/2):enable='between(t\\,${start}\\,${stop})'`;
    }
  } else if (input.subtitle.trim()) {
    chain += `,drawtext=fontfile='${font}':text='${escapeDrawtext(input.subtitle.trim())}':fontsize=${size}:fontcolor=${color}:borderw=2:bordercolor=black:x=(w*${input.textX.toFixed(3)}-text_w/2):y=(h*${input.textY.toFixed(3)}-text_h/2):enable='between(t\\,0.30\\,${subtitleEnd})'`;
  }
  if (input.onscreen?.trim() && input.onscreen.trim() !== input.subtitle.trim()) {
    const onscreenY = Math.max(0.12, Math.min(0.9, input.textY - 0.18)).toFixed(3);
    chain += `,drawtext=fontfile='${font}':text='${escapeDrawtext(input.onscreen.trim())}':fontsize=${Math.max(24, size - 6)}:fontcolor=${color}:borderw=2:bordercolor=black:x=(w*${input.textX.toFixed(3)}-text_w/2):y=(h*${onscreenY}-text_h/2):enable='between(t\\,0.30\\,${subtitleEnd})'`;
  }
  void credit;
  if (input.website.trim()) {
    const start = Math.max(0.4, input.logoAppearsAt != null && input.logoAppearsAt > 0.4 ? input.logoAppearsAt : input.end - 1.8).toFixed(2);
    const websiteY = input.height > input.width ? "h-text_h-(h*0.045)" : "(h*0.72)";
    chain += `,drawtext=fontfile='${font}':text='${escapeDrawtext(input.website.trim())}':fontsize=${Math.max(26, size - 4)}:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:x=(w-text_w)/2:y=${websiteY}:enable='gte(t\\,${start})'`;
  }
  return `${chain}[vout]`;
}

async function encode(input: {
  ffmpeg: string;
  picture: string;
  voice: string;
  music: string;
  output: string;
  font: string;
  subtitle: string;
  onscreen?: string;
  logoPath?: string;
  website: string;
  musicVolume: number;
  voiceVolume: number;
  textSize: number;
  textX: number;
  textY: number;
  textColor: string;
  studioCredit: boolean;
  timecode: number | null;
  timecodeEnd: number | null;
  /** A paused time only moves the music dip when the instruction is about the music. */
  scopeMusic: boolean;
  /** One mixed track: new words are drawn, the existing audio is kept. */
  mixed: boolean;
  logoAppearsAt?: number | null;
  cues?: Array<{ text: string; start: number; end: number }>;
  logoSide?: "left" | "right";
  creditPath?: string;
}): Promise<void> {
  const { ffprobePath, ffprobeExists } = await resolveFfmpegBinaries();
  if (!ffprobeExists) throw new Error("FFPROBE_MISSING");
  const probed = await probe(ffprobePath, input.picture);
  const end = input.timecodeEnd != null ? Math.min(probed.duration, Math.max(0.4, input.timecodeEnd)) : probed.duration;
  const timeout = Math.min(280_000, Math.max(120_000, Math.round(probed.duration * 10_000)));
  const logoIndex = input.logoPath ? (input.mixed ? 1 : 3) : null;
  const creditIndex = input.studioCredit && input.creditPath
    ? (input.mixed ? 1 : 3) + (input.logoPath ? 1 : 0)
    : null;
  const withLogo = (filter: string) => {
    if (logoIndex == null || !input.logoPath) return filter;
    const stop = input.logoAppearsAt != null && input.logoAppearsAt > 0.4 ? input.logoAppearsAt : end - 0.15;
    const place = input.logoSide === "left" ? "24:24" : "main_w-overlay_w-24:24";
    const logoWidth = Math.min(160, Math.max(36, Math.round(probed.width * 0.16)));
    return `${filter.replace("[vout]", "[vbase]")};[${logoIndex}:v]scale=${logoWidth}:-1[lg];[vbase][lg]overlay=${place}:enable='between(t,0.2,${Math.max(0.4, stop).toFixed(2)})'[vout]`;
  };
  const withCredit = (filter: string) => {
    if (creditIndex == null) return filter;
    const x = Math.max(24, Math.round(probed.width * 0.05));
    const y = Math.max(24, Math.round(probed.height * 0.05));
    return `${filter.replace("[vout]", "[vcreditbase]")};[${creditIndex}:v]format=rgba[credit];[vcreditbase][credit]overlay=${x}:${y}:eof_action=repeat[vout]`;
  };
  if (input.mixed) {
    const filter = withCredit(withLogo(videoFilter({ ...input, width: probed.width, height: probed.height, duration: probed.duration, end })));
    const ran = await run(input.ffmpeg, [
      "-y",
      "-i", input.picture,
      ...(input.logoPath ? ["-i", input.logoPath] : []),
      ...(input.studioCredit && input.creditPath ? ["-i", input.creditPath] : []),
      "-filter_complex", filter,
      "-map", "[vout]",
      "-map", "0:a:0",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "160k",
      "-t", end.toFixed(3),
      "-movflags", "+faststart",
      input.output,
    ], timeout);
    if (ran.code !== 0) throw new Error(ran.stderr.slice(-500) || "FFMPEG_FAILED");
    const info = await stat(input.output);
    if (info.size < 1000) throw new Error("EXPORT_EMPTY");
    return;
  }
  const musicFrom = input.scopeMusic && input.timecode != null && input.timecode > 0.2 && input.timecode < end ? input.timecode : null;
  const music = musicFrom == null
    ? `volume=${input.musicVolume.toFixed(3)}`
    : `volume='if(lt(t\\,${musicFrom.toFixed(3)})\\,1\\,${input.musicVolume.toFixed(3)})'`;
  const filter = [
    withCredit(withLogo(videoFilter({ ...input, width: probed.width, height: probed.height, duration: probed.duration, end }))),
    `[1:a]atrim=start=0:end=${end.toFixed(3)},asetpts=PTS-STARTPTS,volume=${input.voiceVolume.toFixed(3)}[voice]`,
    `[2:a]atrim=start=0:end=${end.toFixed(3)},asetpts=PTS-STARTPTS,${music}[music]`,
    "[voice][music]amix=inputs=2:duration=first:dropout_transition=0[aout]",
  ].join(";");
  const ran = await run(input.ffmpeg, [
    "-y",
    "-i", input.picture,
    "-i", input.voice,
    "-i", input.music,
    ...(input.logoPath ? ["-i", input.logoPath] : []),
    ...(input.studioCredit && input.creditPath ? ["-i", input.creditPath] : []),
    "-filter_complex", filter,
    "-map", "[vout]",
    "-map", "[aout]",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-shortest",
    "-movflags", "+faststart",
    input.output,
  ], timeout);
  if (ran.code !== 0) throw new Error(ran.stderr.slice(-500) || "FFMPEG_FAILED");
  const info = await stat(input.output);
  if (info.size < 1000) throw new Error("EXPORT_EMPTY");
}

async function sha(file: string): Promise<string> {
  const { readFile } = await import("node:fs/promises");
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

export async function commitCustomerRevision(input: RevisionRequest): Promise<RevisionResult> {
  assertLocalTestDatabase();
  const key = revisionIdempotencyKey({
    projectId: input.projectId,
    versionId: input.sourceVersionId,
    subtitle: input.subtitle,
    musicVolume: input.musicVolume,
    website: input.website,
    studioCredit: input.studioCredit,
    timecode: input.timecode,
    timecodeEnd: input.timecodeEnd,
    textSize: input.textSize,
    textY: input.textY,
    onscreen: input.onscreen,
    logo: Boolean(input.logoPath),
    cues: input.cues?.map((cue) => cue.text).join("~"),
    logoSide: input.logoSide,
  });
  const pending = flights.get(key);
  if (pending) return pending;
  const job = perform(input, key).finally(() => flights.delete(key));
  flights.set(key, job);
  return job;
}

async function perform(input: RevisionRequest, key: string): Promise<RevisionResult> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    include: { renderVersions: { orderBy: { renderVersionNumber: "desc" } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const existing = project.renderVersions.find((row) => {
    const snapshot = row.settingsSnapshot as { idempotencyKey?: string } | null;
    return row.status === "completed" && snapshot?.idempotencyKey === key;
  });
  if (existing?.finalVideoUrl) {
    return {
      reused: true,
      projectId: project.id,
      versionId: existing.id,
      versionNumber: existing.renderVersionNumber,
      videoUrl: existing.finalVideoUrl,
      cleanUrl: existing.cleanVideoUrl,
      downloadUrl: `${existing.finalVideoUrl}${existing.finalVideoUrl.includes("?") ? "&" : "?"}download=1`,
      sourceVersionNumber: Number((existing.settingsSnapshot as { sourceVersionNumber?: number }).sourceVersionNumber ?? 0),
    };
  }
  const handoff = (project.studioHandoffJson ?? {}) as Handoff;
  const layers = handoff.creativeProduction?.customerLayers ?? {};
  const source = project.renderVersions.find((row) => row.id === input.sourceVersionId) ?? project.renderVersions.find((row) => row.status === "completed");
  if (!source) throw new Error("SOURCE_VERSION_MISSING");
  const picture = layers.picturePath || handoff.creativeProduction?.motionPath || "";
  const voice = layers.voicePath || handoff.creativeProduction?.voicePath || "";
  const music = layers.musicPath || handoff.creativeProduction?.musicPath || "";
  const mixed = layers.separateAudio !== true;
  if (!picture || (!mixed && (!voice || !music))) throw new Error("STEMS_REQUIRED");
  for (const file of mixed ? [picture] : [picture, voice, music]) {
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) throw new Error("STEMS_REQUIRED");
  }
  let logoPath = input.logoPath || layers.logoPath || "";
  if (logoPath) {
    const logoInfo = await stat(logoPath).catch(() => null);
    if (!logoInfo?.isFile()) logoPath = "";
  }
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  const creditPath = path.join(process.cwd(), "public", "studio-credit-badge.png");
  await access(creditPath);
  const font = await fontFile();
  const number = (project.renderVersions[0]?.renderVersionNumber ?? 0) + 1;
  const dir = path.join(process.cwd(), ".local-media", "creative", project.id);
  await mkdir(dir, { recursive: true });
  const creditFile = path.join(dir, `version-${number}-credit.mp4`);
  const cleanFile = path.join(dir, `version-${number}-clean.mp4`);
  const shared = {
    ffmpeg: bins.ffmpegPath,
    picture,
    voice,
    music,
    font,
    subtitle: input.subtitle,
    website: input.website,
    voiceVolume: input.voiceVolume,
    textSize: input.textSize,
    textX: input.textX,
    textY: input.textY,
    textColor: input.textColor,
    onscreen: input.onscreen ?? "",
    logoPath,
    cues: input.cues,
    logoSide: input.logoSide,
    timecode: input.timecode,
    timecodeEnd: input.timecodeEnd,
    scopeMusic: !mixed && /(muziek|music|volume)/i.test(input.instruction),
    mixed,
    logoAppearsAt: typeof layers.creditHideAt === "number" ? layers.creditHideAt : null,
    musicVolume: mixed ? 1 : input.musicVolume,
    creditPath,
  };
  try {
    await encode({ ...shared, output: creditFile, studioCredit: true });
    await encode({ ...shared, output: cleanFile, studioCredit: false });
  } catch (error) {
    await rm(creditFile, { force: true }).catch(() => undefined);
    await rm(cleanFile, { force: true }).catch(() => undefined);
    throw error;
  }
  const chosen = input.studioCredit ? creditFile : cleanFile;
  const sourceFile = handoff.creativeProduction?.versions?.find((row) => row.number === source.renderVersionNumber)?.path;
  if (sourceFile) {
    const [before, after] = await Promise.all([sha(sourceFile).catch(() => ""), sha(chosen)]);
    if (before && before === after) throw new Error("EXPORT_UNCHANGED");
  }
  const finalName = path.join(dir, `version-${number}.mp4`);
  await rename(chosen, finalName);
  const videoUrl = `/api/studio/creative-production/media?projectId=${project.id}&version=${number}`;
  const cleanUrl = `${videoUrl}&clean=1`;
  const snapshot: Prisma.InputJsonObject = {
    change: "local_revision",
    idempotencyKey: key,
    sourceVersionId: source.id,
    sourceVersionNumber: source.renderVersionNumber,
    instruction: input.instruction.slice(0, 500),
    subtitle: input.subtitle,
    spoken: input.spoken,
    onscreen: input.onscreen ?? "",
    spokenPrepared: input.spoken.trim().length > 0 && input.spoken.trim() !== (layers.spoken ?? "").trim(),
    spokenRendered: false,
    website: input.website,
    musicVolume: input.musicVolume,
    voiceVolume: input.voiceVolume,
    textSize: input.textSize,
    textX: input.textX,
    textY: input.textY,
    timecode: input.timecode,
    timecodeEnd: input.timecodeEnd,
    studioCredit: input.studioCredit,
    discountHcEnjoyed: 0,
    brandingUpgraded: false,
    files: { picture, voice, music, output: finalName, clean: cleanFile, credit: input.studioCredit ? finalName : creditFile },
    steps: ["subtitle", mixed ? "audio_kept" : "music_volume", "website", input.studioCredit ? "studio_credit" : "clean_export"],
    costStatus: "local_zero",
    hcReserved: 0,
    hcConsumed: 0,
    providerCalls: 0,
    reused: ["picture", "voice", "music"],
  };
  await prisma.projectRenderVersion.updateMany({ where: { projectId: project.id, isDefault: true }, data: { isDefault: false } });
  const version = await prisma.projectRenderVersion.create({
    data: {
      projectId: project.id,
      renderVersionNumber: number,
      kind: "text_rerender",
      status: "completed",
      sourceImageSetId: source.sourceImageSetId,
      createdFromRenderId: source.id,
      isDefault: true,
      finalVideoUrl: videoUrl,
      cleanVideoUrl: input.studioCredit ? null : cleanUrl,
      promptSnapshot: { localRevision: true, testMedia: true },
      storyboardSnapshot: { spoken: input.spoken, subtitle: input.subtitle, website: input.website },
      settingsSnapshot: snapshot,
      versionNote: input.instruction.slice(0, 180),
      completedAt: new Date(),
    },
  });
  const versions = [...(handoff.creativeProduction?.versions ?? [])];
  versions.push({
    number,
    path: finalName,
    cleanPath: input.studioCredit ? cleanFile : finalName,
    creditPath: input.studioCredit ? finalName : creditFile,
    versionId: version.id,
  });
  const nextHandoff: Handoff = {
    ...handoff,
    creativeProduction: {
      ...handoff.creativeProduction,
      versions,
      customerLayers: {
        ...layers,
        spoken: input.spoken || layers.spoken,
        subtitle: input.subtitle,
        website: input.website,
        musicVolume: mixed ? (typeof layers.musicVolume === "number" ? layers.musicVolume : 1) : input.musicVolume,
        textSize: input.textSize,
        textX: input.textX,
        textY: input.textY,
        onscreen: input.onscreen ?? layers.onscreen,
        logoPath: input.logoPath || layers.logoPath,
        separateAudio: layers.separateAudio === true,
        bakedText: layers.bakedText === true,
        editability: layers.separateAudio === true && voice && music && picture ? "full" : picture ? "partial" : "flat",
        creditHideAt: layers.creditHideAt,
        picturePath: picture,
        voicePath: voice,
        musicPath: music,
      },
    },
  };
  await prisma.animationProject.update({
    where: { id: project.id },
    data: { studioHandoffJson: nextHandoff as Prisma.InputJsonObject, status: "completed" },
  });
  return {
    reused: false,
    projectId: project.id,
    versionId: version.id,
    versionNumber: number,
    videoUrl,
    cleanUrl,
    downloadUrl: `${videoUrl}&download=1`,
    sourceVersionNumber: source.renderVersionNumber,
  };
}
