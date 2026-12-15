/**
 * Local customer media files. Originals stay on disk.
 * A derived crop, trim, frame or audio file gets its own asset and parent.
 */

import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import {
  aspectLabel,
  classifyCustomerMedia,
  planMediaAnalysis,
  readImageSize,
  sha256Hex,
  shotsFromCutTimes,
  type ClassifiedMedia,
} from "@/lib/studio-2-media";
import type { StudioLibraryAssetFamily } from "@/lib/studio-library-types";
import { upsertLibraryAsset, type StudioLibraryAssetRow } from "@/server/studio-library/library-asset-service";
import { commitUserStorage, releaseUserStorage, reserveUserStorage } from "@/server/studio-account/studio-storage-enforcement";

const SOURCE_KIND = "customer_upload";

export function localMediaRoot(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), ".local-media");
}

export function ownedMediaPath(ownerId: string, fileName: string, root = localMediaRoot()): string | null {
  if (!/^[a-z0-9]+$/i.test(ownerId)) return null;
  if (!/^[a-f0-9]{64}(?:-[a-z0-9]+)?\.[a-z0-9]+$/.test(fileName)) return null;
  const dir = path.resolve(root, ownerId);
  const file = path.resolve(dir, fileName);
  if (!file.startsWith(`${dir}${path.sep}`)) return null;
  return file;
}

function storageKeyFor(ownerId: string, fileName: string): string {
  return `local-media/${ownerId}/${fileName}`;
}

function fileNameFromKey(storageKey: string, ownerId: string): string | null {
  const prefix = `local-media/${ownerId}/`;
  if (!storageKey.startsWith(prefix)) return null;
  const fileName = storageKey.slice(prefix.length);
  return fileName.includes("/") ? null : fileName;
}

export function resolveStoredMediaFile(storageKey: string, ownerId: string): string | null {
  const fileName = fileNameFromKey(storageKey, ownerId);
  if (!fileName) return null;
  return ownedMediaPath(ownerId, fileName);
}

async function runTool(command: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout = `${stdout}${chunk.toString("utf8")}`.slice(-120_000);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-120_000);
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ code: 1, stdout, stderr });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

type Probe = {
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  fps: string | null;
  hasAudio: boolean;
  subtitleStreams: number;
  shots: { start: number; end: number }[];
  shotSource: "luminance_cuts" | "single_span" | "unavailable";
  coverage: "full_span" | "partial" | "not_run";
};

async function probeFile(filePath: string, kind: ClassifiedMedia["kind"], imageSize: { width: number; height: number } | null): Promise<Probe> {
  const empty: Probe = {
    durationSeconds: null,
    width: imageSize?.width ?? null,
    height: imageSize?.height ?? null,
    videoCodec: null,
    audioCodec: null,
    fps: null,
    hasAudio: false,
    subtitleStreams: 0,
    shots: [],
    shotSource: "unavailable",
    coverage: "not_run",
  };
  if (kind === "image") return empty;
  const bins = await resolveFfmpegBinaries().catch(() => null);
  if (!bins?.ffprobeExists) return empty;
  const probed = await runTool(bins.ffprobePath, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath], 8000);
  if (probed.code !== 0) return empty;
  let parsed: { format?: { duration?: string }; streams?: Array<Record<string, string>> } = {};
  try {
    parsed = JSON.parse(probed.stdout) as typeof parsed;
  } catch {
    return empty;
  }
  const streams = parsed.streams ?? [];
  const video = streams.find((stream) => stream.codec_type === "video");
  const audio = streams.find((stream) => stream.codec_type === "audio");
  const duration = Number(parsed.format?.duration);
  const width = Number(video?.width);
  const height = Number(video?.height);
  const result: Probe = {
    ...empty,
    durationSeconds: Number.isFinite(duration) ? duration : null,
    width: Number.isFinite(width) ? width : empty.width,
    height: Number.isFinite(height) ? height : empty.height,
    videoCodec: video?.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
    fps: video?.avg_frame_rate ?? null,
    hasAudio: Boolean(audio),
    subtitleStreams: streams.filter((stream) => stream.codec_type === "subtitle").length,
    shotSource: "single_span",
    coverage: "full_span",
    shots: Number.isFinite(duration) && duration > 0 ? [{ start: 0, end: duration }] : [],
  };
  if (kind === "video" && bins.ffmpegExists && result.durationSeconds && result.durationSeconds <= 30) {
    const scene = await runTool(
      bins.ffmpegPath,
      ["-i", filePath, "-filter:v", "select='gt(scene,0.4)',showinfo", "-f", "null", "-"],
      8000
    );
    const cuts = [...scene.stderr.matchAll(/pts_time:([0-9.]+)/g)].map((match) => Number(match[1])).filter((value) => Number.isFinite(value));
    const built = shotsFromCutTimes(result.durationSeconds, cuts);
    result.shots = built.shots;
    result.coverage = built.coverage;
    result.shotSource = cuts.length > 0 ? "luminance_cuts" : "single_span";
  }
  return result;
}

async function writeOwned(ownerId: string, fileName: string, bytes: Buffer): Promise<string> {
  const file = ownedMediaPath(ownerId, fileName);
  if (!file) throw new Error("INVALID_MEDIA_PATH");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return file;
}

function familyFor(kind: ClassifiedMedia["kind"]): StudioLibraryAssetFamily {
  if (kind === "video") return "video";
  if (kind === "audio") return "upload";
  return "image";
}

async function existingUpload(ownerId: string, contentHash: string): Promise<StudioLibraryAssetRow | null> {
  return prisma.studioLibraryAsset.findFirst({
    where: { ownerId, sourceKind: SOURCE_KIND, sourceId: contentHash, deletedAt: null },
  });
}

export async function ingestCustomerMedia(input: {
  ownerId: string;
  fileName: string;
  bytes: Buffer;
}): Promise<{ ok: true; asset: StudioLibraryAssetRow; reused: boolean } | { ok: false; status: number; code: string; messageNl: string }> {
  const classified = classifyCustomerMedia({ fileName: input.fileName, bytes: input.bytes });
  if (!classified.ok) return { ok: false, status: classified.code === "FILE_TOO_LARGE" ? 413 : 400, code: classified.code, messageNl: classified.messageNl };
  const hash = sha256Hex(input.bytes);
  const prior = await existingUpload(input.ownerId, hash);
  if (prior) return { ok: true, asset: prior, reused: true };

  const hold = await reserveUserStorage(input.ownerId, input.bytes.length);
  if (!hold.ok) {
    return { ok: false, status: 413, code: "STORAGE_QUOTA_EXCEEDED", messageNl: "Je opslag is vol." };
  }
  const fileName = `${hash}.${classified.media.extension}`;
  try {
    const file = await writeOwned(input.ownerId, fileName, input.bytes);
    const imageSize = classified.media.kind === "image" ? readImageSize(input.bytes) : null;
    const probe = await probeFile(file, classified.media.kind, imageSize);
    const plan = planMediaAnalysis(hash);
    const width = probe.width;
    const height = probe.height;
    const asset = await upsertLibraryAsset({
      ownerId: input.ownerId,
      family: familyFor(classified.media.kind),
      category: classified.media.kind,
      title: input.fileName.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "Bestand",
      origin: "uploaded",
      previewUrl: "",
      downloadUrl: "",
      storageKey: storageKeyFor(input.ownerId, fileName),
      mimeType: classified.media.mimeType,
      backingStore: "local_media",
      sourceKind: SOURCE_KIND,
      sourceId: hash,
      width,
      height,
      durationSeconds: probe.durationSeconds,
      aspectRatio: width && height ? aspectLabel(width, height) : "",
      metadata: {
        media: {
          bytes: input.bytes.length,
          playback: classified.media.playback,
          videoCodec: probe.videoCodec,
          audioCodec: probe.audioCodec,
          fps: probe.fps,
          hasAudio: probe.hasAudio,
          subtitleStreams: probe.subtitleStreams,
          shots: probe.shots,
          shotSource: probe.shotSource,
          coverage: probe.coverage,
          technicalStatus: "ready",
          semanticStatus: plan.semanticStatus,
          analysisKey: plan.reuseKey,
        },
      },
    });
    const delivery = `/api/studio/library/media/${asset.id}`;
    const saved = await prisma.studioLibraryAsset.update({
      where: { id: asset.id },
      data: { previewUrl: delivery, downloadUrl: `${delivery}?download=1` },
    });
    await commitUserStorage({
      userId: input.ownerId,
      reservationId: hold.reservationId,
      actualBytes: input.bytes.length,
      storageKey: storageKeyFor(input.ownerId, fileName),
    });
    return { ok: true, asset: saved, reused: false };
  } catch {
    await releaseUserStorage(input.ownerId, hold.reservationId);
    return { ok: false, status: 500, code: "STORE_FAILED", messageNl: "Het bestand is niet opgeslagen." };
  }
}

export async function recordAnalysisChoice(input: {
  ownerId: string;
  assetId: string;
  confirm: boolean;
}): Promise<{ ok: true; chargedHc: 0; semanticStatus: string } | { ok: false; status: number }> {
  const asset = await prisma.studioLibraryAsset.findFirst({
    where: { id: input.assetId, ownerId: input.ownerId, deletedAt: null },
  });
  if (!asset) return { ok: false, status: 404 };
  const metadata = asset.metadataJson && typeof asset.metadataJson === "object" && !Array.isArray(asset.metadataJson)
    ? { ...(asset.metadataJson as Record<string, unknown>) }
    : {};
  const media = metadata.media && typeof metadata.media === "object" ? { ...(metadata.media as Record<string, unknown>) } : {};
  media.semanticStatus = input.confirm ? "not_started_no_tariff" : "cancelled";
  metadata.media = media;
  await prisma.studioLibraryAsset.update({
    where: { id: asset.id },
    data: { metadataJson: metadata as Prisma.InputJsonValue, creditsSpent: 0 },
  });
  return { ok: true, chargedHc: 0, semanticStatus: String(media.semanticStatus) };
}

async function saveDerived(input: {
  ownerId: string;
  parent: StudioLibraryAssetRow;
  bytes: Buffer;
  fileName: string;
  title: string;
  family: StudioLibraryAssetFamily;
  mimeType: string;
  kind: ClassifiedMedia["kind"];
}): Promise<StudioLibraryAssetRow> {
  const hash = sha256Hex(input.bytes);
  const prior = await existingUpload(input.ownerId, hash);
  if (prior) return prior;
  const hold = await reserveUserStorage(input.ownerId, input.bytes.length);
  if (!hold.ok) throw new Error("STORAGE_QUOTA_EXCEEDED");
  try {
    const file = await writeOwned(input.ownerId, input.fileName, input.bytes);
    const imageSize = input.kind === "image" ? readImageSize(input.bytes) : null;
    const probe = await probeFile(file, input.kind, imageSize);
    const asset = await upsertLibraryAsset({
      ownerId: input.ownerId,
      family: input.family,
      category: input.kind,
      title: input.title,
      origin: "derived",
      storageKey: storageKeyFor(input.ownerId, input.fileName),
      mimeType: input.mimeType,
      backingStore: "local_media",
      sourceKind: SOURCE_KIND,
      sourceId: hash,
      parentAssetId: input.parent.id,
      width: probe.width,
      height: probe.height,
      durationSeconds: probe.durationSeconds,
      metadata: { media: { bytes: input.bytes.length, derivedFrom: input.parent.id, technicalStatus: "ready", semanticStatus: "not_offered" } },
    });
    const delivery = `/api/studio/library/media/${asset.id}`;
    const saved = await prisma.studioLibraryAsset.update({
      where: { id: asset.id },
      data: { previewUrl: delivery, downloadUrl: `${delivery}?download=1` },
    });
    await commitUserStorage({
      userId: input.ownerId,
      reservationId: hold.reservationId,
      actualBytes: input.bytes.length,
      storageKey: storageKeyFor(input.ownerId, input.fileName),
    });
    return saved;
  } catch (error) {
    await releaseUserStorage(input.ownerId, hold.reservationId);
    throw error;
  }
}

export async function deriveCustomerMedia(input: {
  ownerId: string;
  assetId: string;
  op: "crop" | "frame" | "trim" | "audio";
}): Promise<{ ok: true; asset: StudioLibraryAssetRow } | { ok: false; status: number; messageNl: string }> {
  const parent = await prisma.studioLibraryAsset.findFirst({
    where: { id: input.assetId, ownerId: input.ownerId, deletedAt: null, backingStore: "local_media" },
  });
  if (!parent) return { ok: false, status: 404, messageNl: "Dit bestand is niet gevonden." };
  const source = resolveStoredMediaFile(parent.storageKey, input.ownerId);
  if (!source) return { ok: false, status: 404, messageNl: "Het origineel is niet beschikbaar." };
  const hash = parent.sourceId.slice(0, 64);
  const bins = await resolveFfmpegBinaries().catch(() => null);

  if (input.op === "crop") {
    if (!parent.mimeType.startsWith("image/") || !parent.width || !parent.height) {
      return { ok: false, status: 400, messageNl: "Van deze foto kan geen vierkant worden gemaakt." };
    }
    const side = Math.min(parent.width, parent.height);
    const left = Math.floor((parent.width - side) / 2);
    const top = Math.floor((parent.height - side) / 2);
    const sharp = (await import("sharp")).default;
    const bytes = await sharp(source).extract({ left, top, width: side, height: side }).png().toBuffer();
    const asset = await saveDerived({
      ownerId: input.ownerId,
      parent,
      bytes,
      fileName: `${hash}-crop.png`,
      title: `${parent.title} vierkant`,
      family: "image",
      mimeType: "image/png",
      kind: "image",
    });
    return { ok: true, asset };
  }

  if (!bins?.ffmpegExists) return { ok: false, status: 503, messageNl: "Video bewerken is op deze computer nu niet beschikbaar." };
  const target = ownedMediaPath(input.ownerId, `${hash}-${input.op}.${input.op === "audio" ? "wav" : input.op === "frame" ? "png" : "mp4"}`);
  if (!target) return { ok: false, status: 400, messageNl: "Het afgeleide bestand kan niet worden geplaatst." };
  const args =
    input.op === "frame"
      ? ["-y", "-ss", "0.4", "-i", source, "-frames:v", "1", target]
      : input.op === "trim"
        ? ["-y", "-i", source, "-ss", "0", "-t", "1", "-c", "copy", target]
        : ["-y", "-i", source, "-vn", "-acodec", "pcm_s16le", target];
  const ran = await runTool(bins.ffmpegPath, args, 12000);
  if (ran.code !== 0) return { ok: false, status: 400, messageNl: "Dit bestand kon niet zo worden bewerkt." };
  const bytes = await readFile(target);
  const asset = await saveDerived({
    ownerId: input.ownerId,
    parent,
    bytes,
    fileName: path.basename(target),
    title: input.op === "frame" ? `${parent.title} beeld` : input.op === "trim" ? `${parent.title} ingekort` : `${parent.title} geluid`,
    family: input.op === "audio" ? "upload" : input.op === "frame" ? "image" : "video",
    mimeType: input.op === "audio" ? "audio/wav" : input.op === "frame" ? "image/png" : "video/mp4",
    kind: input.op === "audio" ? "audio" : input.op === "frame" ? "image" : "video",
  });
  return { ok: true, asset };
}
