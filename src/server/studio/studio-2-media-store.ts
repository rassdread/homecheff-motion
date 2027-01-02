/**
 * Customer media editing. Originals stay in their existing private storage.
 * A derived crop, trim, frame or audio file gets its own asset and parent.
 */

import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { studioProductionDownloadName } from "@/lib/studio-production-download-name";
import type { Prisma } from "@prisma/client";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { prisma } from "@/lib/prisma";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { resolveConfiguredFontPath } from "@/lib/video-ffmpeg-capability";
import { duckExpression, SUBJECT_PAD, subjectsFromDetections, visionSampleTimes, type DetectionSample } from "@/lib/studio-2-direction";
import {
  cropRectFrom,
  drawtextChain,
  timedLayers, closingArtwork,
  findExportByKey,
  outputWindow,
  parseMediaEdit,
  type StudioEditExport,
} from "@/lib/studio-2-media-edit";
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
import { directStudioLibraryMp4Path, matchesDirectStudioLibraryBlobUrl, STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES } from "@/lib/studio-library-upload-contract";
import { customerLibraryMediaUrl } from "@/lib/studio-media-classification";
import { getLibraryAssetForOwner, upsertLibraryAsset, type StudioLibraryAssetRow } from "@/server/studio-library/library-asset-service";
import { commitUserStorage, releaseUserStorage, reserveUserStorage } from "@/server/studio-account/studio-storage-enforcement";
import { persistLiveProductionBytes } from "@/server/studio/live-local-media";
import { downloadStudioMedia, isPrivateBlobConfigured, uploadCustomerMediaBlob } from "@/lib/vercel-blob-config";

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

function storedEditorBlob(asset: StudioLibraryAssetRow): string | null {
  const url = asset.downloadUrl?.trim() || asset.previewUrl?.trim() || "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password ||
      !/^[a-z0-9-]+(?:\.(?:private|public))?\.blob\.vercel-storage\.com$/i.test(parsed.hostname)) return null;
    if (asset.sourceId.startsWith("direct:")) {
      const expectedPath = directStudioLibraryMp4Path(asset.ownerId, asset.sourceId.slice("direct:".length));
      return expectedPath && asset.storageKey === expectedPath && matchesDirectStudioLibraryBlobUrl(parsed, expectedPath)
        ? parsed.href : null;
    }
    // A user-owned Library record can have client-entered URLs. Require an
    // owner-specific object path before making a credentialed Blob read.
    if (parsed.hostname.endsWith(".private.blob.vercel-storage.com")) {
      const path = parsed.pathname;
      if (!/^[a-z0-9_-]+$/i.test(asset.ownerId) || /%2f|%5c|%25/i.test(path) ||
        ![`/production/${asset.ownerId}/`, `/studio/${asset.ownerId}/`].some((prefix) => path.startsWith(prefix))) return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

async function ownedEditorAsset(ownerId: string, assetId: string) {
  const asset = await getLibraryAssetForOwner(assetId, ownerId);
  if (!asset || !/^(?:image|video|audio)\//.test(asset.mimeType)) return null;
  const source = asset.backingStore === "local_media" ? resolveStoredMediaFile(asset.storageKey, ownerId) : storedEditorBlob(asset);
  return source ? asset : null;
}

/** Call with a row returned by the owner-scoped lookup; URLs never come from the request body. */
async function stageEditorSource(asset: StudioLibraryAssetRow, dir: string, name: string): Promise<string | null> {
  if (asset.backingStore === "local_media") return resolveStoredMediaFile(asset.storageKey, asset.ownerId);
  const url = storedEditorBlob(asset);
  if (!url) return null;
  const response = await downloadStudioMedia(url, 30_000);
  const body = response.body;
  if (!response.ok || !body || Number(response.headers.get("content-length")) > STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES) {
    await body?.cancel().catch(() => undefined);
    return null;
  }
  const target = path.join(dir, name);
  const reader = body.getReader();
  async function* boundedBody() {
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        total += value.byteLength;
        if (total > STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES) throw new Error("media_too_large");
        yield value;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }
  await pipeline(boundedBody(), createWriteStream(target, { mode: 0o600 }));
  return target;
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
  generatedVoiceJob?: {id:string;hc:number};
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
    const body = (await hold.response.json().catch(() => null)) as { code?: string } | null;
    const unresolved = body?.code === "STORAGE_SIZE_UNRESOLVED";
    return {
      ok: false,
      status: 413,
      code: unresolved ? "STORAGE_SIZE_UNRESOLVED" : "STORAGE_QUOTA_EXCEEDED",
      messageNl: unresolved
        ? "De grootte van een eerder bestand is nog niet bekend. Er is niets bij gekomen."
        : "Je opslag is vol.",
    };
  }
  const fileName = `${hash}.${classified.media.extension}`;
  let tempProbe: string | null = null;
  try {
    let file: string | null = null;
    let storageKey = storageKeyFor(input.ownerId, fileName);
    let backingStore = "local_media";
    let previewUrl = "";
    let downloadUrl = "";
    if (!isPrivateBlobConfigured()) {
      try {
        file = await writeOwned(input.ownerId, fileName, input.bytes);
      } catch {
        file = null;
      }
    }
    if (!file) {
      tempProbe = path.join(tmpdir(), `hc-library-${fileName}`);
      await writeFile(tempProbe, input.bytes);
      file = tempProbe;
      const uploaded = await persistLiveProductionBytes({
        ownerId: input.ownerId,
        pathname: `production/${input.ownerId}/library-${hash}.${classified.media.extension}`,
        body: input.bytes,
        contentType: classified.media.mimeType,
        addRandomSuffix: false,
        allowOverwrite: true,
        context: { uploadTarget: "library-media", provider: "local" },
      });
      storageKey = uploaded.pathname;
      backingStore = "blob_manifest";
      previewUrl = uploaded.url;
      downloadUrl = uploaded.url;
    }
    const imageSize = classified.media.kind === "image" ? readImageSize(input.bytes) : null;
    const probe = await probeFile(file, classified.media.kind, imageSize);
    const plan = planMediaAnalysis(hash);
    const width = probe.width;
    const height = probe.height;
    const asset = await upsertLibraryAsset({
      ownerId: input.ownerId,
      family: input.generatedVoiceJob ? "voice" : familyFor(classified.media.kind),
      ...(input.generatedVoiceJob ? {generationJobId:input.generatedVoiceJob.id,creditsSpent:input.generatedVoiceJob.hc} : {}),
      category: classified.media.kind,
      title: input.fileName.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "Bestand",
      origin: input.generatedVoiceJob ? "generated" : "uploaded",
      previewUrl,
      downloadUrl,
      storageKey,
      mimeType: classified.media.mimeType,
      backingStore,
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
    const saved = backingStore === "local_media"
      ? await prisma.studioLibraryAsset.update({
          where: { id: asset.id },
          data: { previewUrl: delivery, downloadUrl: `${delivery}?download=1` },
        })
      : asset;
    await commitUserStorage({
      userId: input.ownerId,
      reservationId: hold.reservationId,
      actualBytes: input.bytes.length,
      storageKey,
    });
    return { ok: true, asset: saved, reused: false };
  } catch {
    await releaseUserStorage(input.ownerId, hold.reservationId);
    return { ok: false, status: 500, code: "STORE_FAILED", messageNl: "Het bestand is niet opgeslagen." };
  } finally {
    if (tempProbe) await rm(tempProbe, { force: true }).catch(() => undefined);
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
  let temporary: string | null = null;
  try {
    const privateOutput = isPrivateBlobConfigured();
    let storageKey = storageKeyFor(input.ownerId, input.fileName);
    let blobUrl = "";
    let file: string;
    if (privateOutput) {
      temporary = await mkdtemp(path.join(tmpdir(), "hc-library-derived-"));
      file = path.join(temporary, input.fileName);
      await writeFile(file, input.bytes, { mode: 0o600 });
      const saved = await uploadCustomerMediaBlob({
        pathname: `production/${input.ownerId}/library-${input.fileName}`,
        body: input.bytes, contentType: input.mimeType, addRandomSuffix: false, allowOverwrite: true,
        context: { uploadTarget: "library-media", provider: "local" },
      });
      storageKey = saved.pathname;
      blobUrl = saved.url;
    } else {
      file = await writeOwned(input.ownerId, input.fileName, input.bytes);
    }
    const imageSize = input.kind === "image" ? readImageSize(input.bytes) : null;
    const probe = await probeFile(file, input.kind, imageSize);
    const asset = await upsertLibraryAsset({
      ownerId: input.ownerId,
      family: input.family,
      category: input.kind,
      title: input.title,
      origin: "derived",
      storageKey,
      mimeType: input.mimeType,
      backingStore: privateOutput ? "blob_manifest" : "local_media",
      previewUrl: blobUrl,
      downloadUrl: blobUrl,
      sourceKind: SOURCE_KIND,
      sourceId: hash,
      parentAssetId: input.parent.id,
      width: probe.width,
      height: probe.height,
      durationSeconds: probe.durationSeconds,
      metadata: { media: { bytes: input.bytes.length, derivedFrom: input.parent.id, hasAudio: probe.hasAudio, shots: probe.shots, shotSource: probe.shotSource, technicalStatus: "ready", semanticStatus: "not_offered" } },
    });
    const delivery = `/api/studio/library/media/${asset.id}`;
    const saved = privateOutput ? asset : await prisma.studioLibraryAsset.update({
      where: { id: asset.id },
      data: { previewUrl: delivery, downloadUrl: `${delivery}?download=1` },
    });
    await commitUserStorage({
      userId: input.ownerId,
      reservationId: hold.reservationId,
      actualBytes: input.bytes.length,
      storageKey,
    });
    return saved;
  } catch (error) {
    await releaseUserStorage(input.ownerId, hold.reservationId);
    throw error;
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function deriveCustomerMedia(input: {
  ownerId: string;
  assetId: string;
  op: "crop" | "frame" | "trim" | "audio";
  crop?: { left?: unknown; top?: unknown; width?: unknown; height?: unknown };
}): Promise<{ ok: true; asset: StudioLibraryAssetRow } | { ok: false; status: number; messageNl: string }> {
  const parent = await ownedEditorAsset(input.ownerId, input.assetId);
  if (!parent) return { ok: false, status: 404, messageNl: "Dit bestand is niet gevonden." };
  const dir = await mkdtemp(path.join(tmpdir(), "hc-library-edit-"));
  try {
    const source = await stageEditorSource(parent, dir, "source");
    if (!source) return { ok: false, status: 404, messageNl: "Het origineel is niet beschikbaar." };

    if (input.op === "crop") {
      if (!parent.mimeType.startsWith("image/") || !parent.width || !parent.height) {
        return { ok: false, status: 400, messageNl: "Van deze foto kan geen vierkant worden gemaakt." };
      }
      const chosen = cropRectFrom({
        left: input.crop?.left,
        top: input.crop?.top,
        width: input.crop?.width,
        height: input.crop?.height,
        imageWidth: parent.width,
        imageHeight: parent.height,
      });
      const side = Math.min(parent.width, parent.height);
      const rect = chosen ?? {
        left: Math.floor((parent.width - side) / 2),
        top: Math.floor((parent.height - side) / 2),
        width: side,
        height: side,
      };
      const sharp = (await import("sharp")).default;
      const bytes = await sharp(source).extract(rect).png().toBuffer();
      const asset = await saveDerived({
        ownerId: input.ownerId,
        parent,
        bytes,
        fileName: `${sha256Hex(bytes)}-crop.png`,
        title: chosen ? `${parent.title} uitsnede` : `${parent.title} vierkant`,
        family: "image",
        mimeType: "image/png",
        kind: "image",
      });
      return { ok: true, asset };
    }

    const bins = await resolveFfmpegBinaries().catch(() => null);
    if (!bins?.ffmpegExists) return { ok: false, status: 503, messageNl: "Video bewerken is op deze computer nu niet beschikbaar." };
    const ext = input.op === "audio" ? "wav" : input.op === "frame" ? "png" : "mp4";
    const target = path.join(dir, `result.${ext}`);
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
      fileName: `${sha256Hex(bytes)}-${input.op}.${ext}`,
      title: input.op === "frame" ? `${parent.title} beeld` : input.op === "trim" ? `${parent.title} ingekort` : `${parent.title} geluid`,
      family: input.op === "audio" ? "upload" : input.op === "frame" ? "image" : "video",
      mimeType: input.op === "audio" ? "audio/wav" : input.op === "frame" ? "image/png" : "video/mp4",
      kind: input.op === "audio" ? "audio" : input.op === "frame" ? "image" : "video",
    });
    return { ok: true, asset };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

type MediaBag = Record<string, unknown>;

function mediaBag(value: unknown): MediaBag {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const root = value as Record<string, unknown>;
  const media = root.media;
  if (!media || typeof media !== "object" || Array.isArray(media)) return {};
  return { ...(media as MediaBag) };
}

function exportRows(media: MediaBag): StudioEditExport[] {
  if (!Array.isArray(media.exports)) return [];
  return media.exports.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    if (typeof item.id !== "string" || typeof item.key !== "string") return [];
    return [{ id: item.id, key: item.key, clean: item.clean === true, title: typeof item.title === "string" ? item.title : "Versie" }];
  });
}

async function writeMedia(asset: StudioLibraryAssetRow, patch: MediaBag): Promise<boolean> {
  const { metadataJson } = asset;
  const root = metadataJson && typeof metadataJson === "object" && !Array.isArray(metadataJson)
    ? { ...(metadataJson as Record<string, unknown>) }
    : {};
  root.media = { ...mediaBag(root), ...patch };
  const saved = await prisma.studioLibraryAsset.updateMany({
    where: { id: asset.id, ownerId: asset.ownerId, deletedAt: null },
    data: { metadataJson: root as Prisma.InputJsonValue },
  });
  return saved.count === 1;
}

export async function readCustomerMediaEdit(ownerId: string, assetId: string, projectId?: string | null, version?: number) {
  const asset = await ownedEditorAsset(ownerId, assetId);
  if (!asset) return null;
  const media = mediaBag(asset.metadataJson);
  let recipe = media.customerEdit;
  if (projectId && version && Number.isInteger(version) && version > 0 && version <= 2147483647) {
    const row = await prisma.projectRenderVersion.findFirst({
      where: { projectId, project: { ownerId }, status: "completed", renderVersionNumber: version },
      select: { settingsSnapshot: true },
    });
    const saved = row?.settingsSnapshot as { editSourceId?: string; editorPlan?: unknown } | null;
    if (saved?.editSourceId === assetId && saved.editorPlan) recipe = saved.editorPlan;
  }
  return {
    title: asset.title,
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
    durationSeconds: asset.durationSeconds,
    edit: parseMediaEdit(recipe),
    exportStatus: typeof media.exportStatus === "string" ? media.exportStatus : "idle",
    exportMessage: typeof media.exportMessage === "string" ? media.exportMessage : "",
    exports: exportRows(media),
    originalUrl: customerLibraryMediaUrl(asset.id),
    shots: Array.isArray(media.shots)
      ? media.shots.flatMap((shot) => {
          if (!shot || typeof shot !== "object") return [];
          const row = shot as Record<string, unknown>;
          const start = Number(row.start);
          const end = Number(row.end);
          if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
          return [{ start, end }];
        }).slice(0, 12)
      : [],
    shotSource: typeof media.shotSource === "string" ? media.shotSource : "unavailable",
  };
}

export async function saveCustomerMediaEdit(ownerId: string, assetId: string, value: unknown) {
  const asset = await ownedEditorAsset(ownerId, assetId);
  if (!asset) return { ok: false as const, status: 404 };
  const edit = parseMediaEdit(value);
  if (!await writeMedia(asset, { customerEdit: edit })) return { ok: false as const, status: 404 };
  return { ok: true as const, edit, chargedHc: 0 as const };
}

const runningExports = new Set<string>();

async function readableFont(): Promise<string> {
  const candidates = [
    resolveConfiguredFontPath(),
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* Try the next installed font. */
    }
  }
  throw new Error("font");
}

async function editorLayerSource(ownerId: string, assetId: string | null, kind: "audio" | "image", dir: string, name: string): Promise<string | null> {
  if (!assetId) return null;
  if (name === "music" && assetId.startsWith("cc0:")) {
    const {listSelectableFreeMusicTracks} = await import("@/lib/free-music/registry");
    const trackId = assetId.slice(4);
    if (!listSelectableFreeMusicTracks(ownerId).some(t => t.trackId === trackId && t.licenseClass === "CC0" && !t.attributionRequired)) return null;
    const {resolveFreeMusicAsset} = await import("@/lib/free-music/resolve-asset");
    const file = await resolveFreeMusicAsset({trackId,kind:"master"});
    if (!file.ok) return null;
    const target = path.join(dir,"music-master");
    await writeFile(target,file.body,{mode:0o600});
    return target;
  }
  const asset = await ownedEditorAsset(ownerId, assetId);
  if (!asset) return null;
  const allowed = kind === "audio"
    ? asset.mimeType.startsWith("audio/") || asset.mimeType.startsWith("video/")
    : asset.mimeType.startsWith("image/");
  if (!allowed) return null;
  return stageEditorSource(asset, dir, name);
}

type ExportOrigin = { projectId: string; version: number; title: string | null };

async function exportOrigin(ownerId: string, value: unknown): Promise<ExportOrigin | null> {
  if (!value || typeof value !== "object") return null;
  const { projectId, version } = value as Partial<ExportOrigin>;
  if (typeof projectId !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(projectId) ||
      typeof version !== "number" || !Number.isInteger(version) || version < 1 || version > 2147483647) return null;
  const row = await prisma.projectRenderVersion.findFirst({
    where: { projectId, renderVersionNumber: version, status: "completed", finalVideoUrl: { not: null }, project: { ownerId } },
    select: { project: { select: { title: true } } },
  });
  return row ? { projectId, version, title: row.project.title } : null;
}

// Serialize version numbering on the owned project. Both views use the same private file.
async function linkEditorVersion(ownerId: string, origin: ExportOrigin, asset: StudioLibraryAssetRow, sourceId: string, edit: ReturnType<typeof parseMediaEdit> | null) {
  const { projectId, version } = origin;
  await prisma.$transaction(async tx => {
    const locked = await tx.animationProject.updateMany({ where: { id: projectId, ownerId }, data: { updatedAt: new Date() } });
    if (locked.count !== 1) throw new Error("PROJECT_NOT_FOUND");
    const source = await tx.projectRenderVersion.findFirst({ where: { projectId, renderVersionNumber: version, status: "completed" } });
    const finalVideoUrl = `/api/studio/library/media/${asset.id}`;
    if (!source || asset.ownerId !== ownerId || asset.family !== "video") throw new Error("SOURCE_MISSING");
    if (await tx.projectRenderVersion.findFirst({ where: { projectId, finalVideoUrl } })) return;
    const latest = await tx.projectRenderVersion.aggregate({ where: { projectId }, _max: { renderVersionNumber: true } });
    const number = (latest._max.renderVersionNumber ?? version) + 1;
    await tx.projectRenderVersion.create({ data: {
      projectId, renderVersionNumber: number, status: "completed", kind: "revision", completedAt: new Date(),
      createdFromRenderId: source.id, sourceImageSetId: source.sourceImageSetId, isDefault: false,
      versionNote: `Montage van versie ${version}`, promptSnapshot: {}, storyboardSnapshot: {},
      settingsSnapshot: { ...(edit ? { editSourceId: sourceId, editorPlan: JSON.parse(JSON.stringify(edit)) } : {}), editorAssetId: asset.id, width: asset.width, height: asset.height, durationSeconds: asset.durationSeconds },
      finalVideoUrl,
    } });
    if (asset.origin === "derived" && !asset.projectId) {
      await tx.studioLibraryAsset.updateMany({ where: { id: asset.id, ownerId, projectId: null, deletedAt: null },
        data: { title: studioProductionDownloadName({ title: origin.title, version: number, variant: "montage" }) } });
    }
  });
}

export async function startCustomerMediaExport(input: {
  origin?: unknown;
  ownerId: string;
  assetId: string;
  exportKey: string;
  clean: boolean;
}) {
  const origin = await exportOrigin(input.ownerId, input.origin);
  if (input.origin != null && !origin) return { ok: false as const, status: 404, messageNl: "De bronversie is niet beschikbaar." };
  const key = input.exportKey.trim().slice(0, 80);
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(key)) {
    return { ok: false as const, status: 400, messageNl: "De exportopdracht is ongeldig." };
  }
  const asset = await ownedEditorAsset(input.ownerId, input.assetId);
  if (!asset || !asset.mimeType.startsWith("video/")) {
    return { ok: false as const, status: 404, messageNl: "Deze video is niet gevonden." };
  }
  const media = mediaBag(asset.metadataJson);
  const existing = findExportByKey(exportRows(media), key);
  if (existing) return { ok: true as const, status: "ready" as const, assetId: existing.id, reused: true, chargedHc: 0 as const };
  const flight = `${asset.id}:${key}`;
  if (runningExports.has(flight) || media.exportStatus === "rendering" && media.exportKey === key) {
    return { ok: true as const, status: "rendering" as const, reused: true, chargedHc: 0 as const };
  }
  runningExports.add(flight);
  try {
    if (!await writeMedia(asset, { exportStatus: "rendering", exportKey: key, exportMessage: "" })) {
      runningExports.delete(flight);
      return { ok: false as const, status: 404, messageNl: "Deze video is niet gevonden." };
    }
  } catch (error) {
    runningExports.delete(flight);
    throw error;
  }
  void finishCustomerExport({ origin, ownerId: input.ownerId, asset, exportKey: key, clean: input.clean, flight }).catch(() => undefined);
  return { ok: true as const, status: "rendering" as const, reused: false, chargedHc: 0 as const };
}

async function finishCustomerExport(input: {
  origin: ExportOrigin | null;
  ownerId: string;
  asset: StudioLibraryAssetRow;
  exportKey: string;
  clean: boolean;
  flight: string;
}) {
  let dir: string | null = null;
  try {
    if (localCreativeFixtureEnabled()) {
      await new Promise((resolve) => setTimeout(resolve, 8000));
    }
    const fresh = await ownedEditorAsset(input.ownerId, input.asset.id);
    if (!fresh) throw new Error("missing");
    const media = mediaBag(fresh.metadataJson);
    const edit = parseMediaEdit(mediaBag(input.asset.metadataJson).customerEdit);
    dir = await mkdtemp(path.join(tmpdir(), "hc-library-export-"));
    const source = await stageEditorSource(fresh, dir, "source");
    const bins = await resolveFfmpegBinaries().catch(() => null);
    if (!source || !bins?.ffmpegExists) throw new Error("ffmpeg");
    const font = await readableFont();
    const probe = fresh.durationSeconds && fresh.width && fresh.height && typeof media.hasAudio === "boolean"
      ? null : await probeFile(source, "video", null);
    const duration = fresh.durationSeconds ?? probe?.durationSeconds ?? edit.trimEnd ?? 0;
    const window = outputWindow({ trimStart: edit.trimStart, trimEnd: edit.trimEnd, duration });
    if (window.seconds < 0.4) throw new Error("trim");
    const voice = input.clean ? null : await editorLayerSource(input.ownerId, edit.voiceAssetId, "audio", dir, "voice");
    const music = input.clean ? null : await editorLayerSource(input.ownerId, edit.musicAssetId, "audio", dir, "music");
    const logo = input.clean ? null : await editorLayerSource(input.ownerId, edit.logo?.assetId ?? null, "image", dir, "logo");
    if (!input.clean && ((edit.musicAssetId && !music) || (edit.voiceAssetId && !voice) || (edit.logo && !logo))) throw new Error("missing");
    const fileName = `${sha256Hex(Buffer.from(`${fresh.id}:${input.exportKey}`))}-${input.clean ? "clean" : "edit"}.mp4`;
    const target = path.join(dir, fileName);
    const textFiles = new Map<string, string>();
    const picture = window.seconds + edit.freezeSeconds;
    const pictureEnd = window.end + edit.freezeSeconds;
    const closing = input.clean ? undefined : timedLayers(edit.layers, window.start, pictureEnd).find(layer => layer.endCard);
    const extra = closing ? closing.end - closing.start : 0;
    const total = picture + extra;
    const chain = drawtextChain({
      textFile: line => {
        const file = path.join(path.dirname(target), `line-${textFiles.size}.txt`);
        textFiles.set(file, line);
        return file;
      },
      layers: edit.layers,
      trimStart: window.start,
      trimEnd: pictureEnd,
      fontPath: font,
      clean: input.clean,
      frameW: fresh.width ?? probe?.width ?? 1280,
      frameH: fresh.height ?? probe?.height ?? 720,
      textStyle: edit.textStyle,
      format: edit.format,
      backgroundLuma: edit.backgroundLuma,
    });
    for (const [file, text] of textFiles) await writeFile(file, text, { mode: 0o600 });
    const args = ["-y", "-i", source];
    if (voice) args.push("-i", voice);
    if (music) args.push(...(edit.loopMusic ? ["-stream_loop", "-1"] : []), "-i", music);
    if (logo && edit.logo) args.push("-loop", "1", "-framerate", "1", "-t", picture.toFixed(3), "-i", logo);
    if (closing) {
      const { frameForFormat } = await import("@/lib/studio-2-text-measure");
      const frame = frameForFormat(edit.format, fresh.width ?? probe?.width ?? 1280, fresh.height ?? probe?.height ?? 720);
      const file = path.join(dir, "closing.png");
      const sharp = (await import("sharp")).default;
      await sharp(Buffer.from(closingArtwork(closing, frame.w, frame.h))).png().toFile(file);
      args.push("-i", file);
    }
    const hasSourceAudio = probe?.hasAudio ?? media.hasAudio === true;
    const hold = edit.freezeSeconds ? `fps=30,tpad=stop_mode=clone:stop_duration=${(edit.freezeSeconds+.1).toFixed(3)},trim=duration=${picture.toFixed(3)},` : "";
    const parts = [
      `[0:v]trim=start=${window.start.toFixed(3)}:end=${window.end.toFixed(3)},setpts=PTS-STARTPTS,${hold}${chain}[vout]`,
    ];
    const labels: string[] = [];
    let index = 1;
    if (hasSourceAudio) {
      parts.push(
        `[0:a]atrim=start=${window.start.toFixed(3)}:end=${window.end.toFixed(3)},asetpts=PTS-STARTPTS,volume=${edit.originalVolume.toFixed(3)}[a0]`
      );
      labels.push("[a0]");
    }
    const speech = edit.speech.map(item => ({ start: Math.max(0, item.start-window.start), end: Math.min(total, item.end-window.start) }));
    if (voice) {
      const delay = Math.round(Math.max(0, edit.voiceStart - window.start) * 1000);
      const seconds = (await probeFile(voice, "audio", null)).durationSeconds;
      if (!seconds || delay / 1000 + seconds > total + .05) throw new Error("voice_too_long");
      speech.push({start: delay / 1000, end: delay / 1000 + seconds});
      parts.push(`[${index}:a]volume=${edit.voiceVolume.toFixed(3)},adelay=${delay}|${delay}[av]`);
      labels.push("[av]");
      index += 1;
    }
    if (music) {
      const offset = edit.musicStart;
      const span = Math.min(total,edit.musicEnd ?? total)-offset;
      if (span < .05) throw new Error("music_window");
      const gain = edit.duckMusic ? duckExpression(edit.musicVolume, speech.map(s=>({start:s.start-offset,end:s.end-offset}))) : edit.musicVolume.toFixed(3);
      const length = edit.loopMusic ? span : Math.min(span, (await probeFile(music, "audio", null)).durationSeconds ?? total);
      const fadeIn = Math.min(edit.fadeIn, length/2), fadeOut = Math.min(edit.fadeOut, length/2);
      const fades = (fadeIn ? `,afade=t=in:d=${fadeIn}` : "") + (fadeOut ? `,afade=t=out:st=${length-fadeOut}:d=${fadeOut}` : "");
      parts.push(`[${index}:a]atrim=duration=${span},asetpts=PTS-STARTPTS,volume=${gain}:eval=frame${fades},adelay=${Math.round(offset*1000)}:all=1[am]`);
      labels.push("[am]");
      index += 1;
    }
    if (logo && edit.logo) {
      const size = Math.max(24, Math.round((fresh.width ?? probe?.width ?? 320) * edit.logo.scale));
      const start = Math.max(0, edit.logo.start - window.start);
      const end = Math.min(picture, edit.logo.end - window.start);
      parts.push(
        `[${index}:v]scale=${size}:${size}[lg]`,
        `[vout][lg]overlay=x='main_w*${edit.logo.x.toFixed(3)}-overlay_w/2':y='main_h*${edit.logo.y.toFixed(3)}-overlay_h/2':enable='between(t\\,${start.toFixed(2)}\\,${end.toFixed(2)})':eof_action=repeat[vlogo]`
      );
    }
    let output = logo && edit.logo ? "[vlogo]" : "[vout]";
    if (closing) {
      // Only pad after the trimmed picture. No earlier frames or audio are replaced.
      parts.push(`${output}fps=30,tpad=stop_mode=clone:stop_duration=${(extra + .1).toFixed(3)}[extended]`,
        `[extended][${index + (logo && edit.logo ? 1 : 0)}:v]overlay=0:0:enable='gte(t,${picture.toFixed(3)})'[closing]`);
      output = "[closing]";
    }
    if (labels.length) {
      parts.push(`${labels[0]}apad=whole_dur=${total.toFixed(3)}[padded]`);
      labels[0] = "[padded]";
    }
    if (labels.length > 1) {
      parts.push(`${labels.join("")}amix=inputs=${labels.length}:duration=first:dropout_transition=0[aout]`);
    }
    args.push("-filter_complex", parts.join(";"), "-map", output);
    if (labels.length === 1) args.push("-map", labels[0]!, "-c:a", "aac");
    else if (labels.length > 1) args.push("-map", "[aout]", "-c:a", "aac");
    else args.push("-an");
    args.push("-t", total.toFixed(3), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", target);
    const ran = await runTool(bins.ffmpegPath, args, 120000);
    if (ran.code !== 0) throw new Error(ran.stderr.slice(-400) || "ffmpeg");
    const bytes = await readFile(target);
    const saved = await saveDerived({
      ownerId: input.ownerId,
      parent: fresh,
      bytes,
      fileName,
      title: studioProductionDownloadName({ title: input.origin?.title || fresh.title.replace(/\.mp4$/i, ""), version: input.origin?.version ?? 1, variant: input.clean ? "zonder-tekst" : "montage" }),
      family: "video",
      mimeType: "video/mp4",
      kind: "video",
    });
    if (input.origin) await linkEditorVersion(input.ownerId, input.origin, saved, fresh.id, input.clean ? null : edit);
    const latest = await ownedEditorAsset(input.ownerId, fresh.id);
    if (!latest) return;
    const rows = exportRows(mediaBag(latest.metadataJson));
    rows.push({ id: saved.id, key: input.exportKey, clean: input.clean, title: saved.title });
    await writeMedia(latest, {
      exportStatus: "ready",
      exportKey: input.exportKey,
      exportMessage: "",
      exports: rows,
    });
  } catch (error) {
    const latest = await ownedEditorAsset(input.ownerId, input.asset.id);
    if (latest) await writeMedia(latest, {
      exportStatus: "failed",
      exportKey: input.exportKey,
      exportMessage: error instanceof Error && error.message === "voice_too_long" ? "Controleer je opname en verleng het eindbeeld tot de stem past." : error instanceof Error ? "De export is niet gelukt. Het origineel blijft staan." : "De export is niet gelukt.",
    }).catch(() => undefined);
  } finally {
    runningExports.delete(input.flight);
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function readLocalVision(ownerId: string, assetId: string): Promise<
  | { ok: false; status: number }
  | {
      ok: true;
      chargedHc: 0;
      reused: boolean;
      failed: boolean;
      source: "rtdetr" | "none";
      labels: string[];
      subjects: DetectionSample extends never ? never : ReturnType<typeof subjectsFromDetections>["subjects"];
      unsupported: string[];
      note: string;
      analysisKey: string;
      backgroundLuma: number | null;
    }
> {
  const asset = await ownedEditorAsset(ownerId, assetId);
  if (!asset) return { ok: false, status: 404 };
  const media = mediaBag(asset.metadataJson);
  const analysisKey = planMediaAnalysis(typeof asset.sourceId === "string" ? asset.sourceId : assetId).reuseKey;
  const cached = media.localVision;
  if (cached && typeof cached === "object" && !Array.isArray(cached)) {
    const row = cached as Record<string, unknown>;
    const planned = visionSampleTimes(asset.durationSeconds ?? (typeof row.duration === "number" ? row.duration : 0), asset.mimeType.startsWith("video/"));
    const sampled = Array.isArray(row.sampledAt) ? row.sampledAt.length : 0;
    const samePad = row.pad === SUBJECT_PAD;
    const sameTimes = Array.isArray(row.sampledAt) && row.sampledAt.every((value, index) => value === planned[index]);
    if (row.key === analysisKey && row.model === "rtdetr" && sampled === planned.length && samePad && sameTimes && Array.isArray(row.subjects)) {
      return {
        ok: true,
        chargedHc: 0,
        reused: true,
        failed: false,
        source: "rtdetr",
        labels: Array.isArray(row.labels) ? row.labels.filter((label): label is string => typeof label === "string") : [],
        subjects: row.subjects as ReturnType<typeof subjectsFromDetections>["subjects"],
        unsupported: ["face", "hand", "logo", "existing_text"],
        note: "Eerder lokaal herkende gebieden zijn hergebruikt.",
        analysisKey,
        backgroundLuma: typeof row.backgroundLuma === "number" ? row.backgroundLuma : null,
      };
    }
  }
  const bins = await resolveFfmpegBinaries().catch(() => null);
  const cannotRead = { ok: true as const, chargedHc: 0 as const, reused: false, failed: true, source: "none" as const, labels: [], subjects: [], unsupported: ["face", "hand", "logo", "existing_text"], note: "Het beeld kon lokaal niet worden gelezen.", analysisKey, backgroundLuma: null };
  if (!bins?.ffmpegExists) return cannotRead;
  const dir = await mkdtemp(path.join(tmpdir(), "hc-vision-"));
  const samples: DetectionSample[] = [];
  let failedNote = "";
  let backgroundLuma: number | null = null;
  const video = asset.mimeType.startsWith("video/");
  let duration = asset.durationSeconds ?? 0;
  let times: number[] = [];
  try {
    const source = await stageEditorSource(asset, dir, "source").catch(() => null);
    if (!source) return cannotRead;
    if (video && !duration) duration = (await probeFile(source, "video", null)).durationSeconds ?? 0;
    times = visionSampleTimes(duration, video);
    const { detectObjectsForEditor } = await import("@/server/animation-export/local-vision/object-detector");
    const { analyzeSafeZonesFromImage } = await import("@/server/animation-export/safe-zone-placement");
    for (const time of times) {
      const frame = path.join(dir, `frame-${Math.round(time * 100)}.png`);
      const args = asset.mimeType.startsWith("video/")
        ? ["-y", "-ss", time.toFixed(3), "-i", source, "-vf", "scale=320:-2", "-frames:v", "1", frame]
        : ["-y", "-i", source, "-vf", "scale=320:-2", "-frames:v", "1", frame];
      const extracted = await runTool(bins.ffmpegPath, args, 8000);
      if (extracted.code !== 0) {
        failedNote = "Er is geen bruikbaar beeld uit dit bestand gehaald.";
        break;
      }
      if (backgroundLuma == null) {
        const zones = await analyzeSafeZonesFromImage(frame).catch(() => null);
        if (zones && zones.zones.length > 0) {
          backgroundLuma = Math.round(zones.zones.reduce((sum, zone) => sum + zone.luma, 0) / zones.zones.length);
        }
      }
      const detected = await detectObjectsForEditor(frame);
      if (detected.failed) {
        failedNote = "Het lokale herkenningsmodel gaf geen resultaat.";
        break;
      }
      for (const item of detected.detections) {
        samples.push({
          label: item.label,
          confidence: item.confidence,
          x: item.box.x,
          y: item.box.y,
          w: item.box.width,
          h: item.box.height,
          time,
        });
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  const mapped = subjectsFromDetections(samples, duration || 1);
  if (failedNote && mapped.subjects.length === 0) {
    return { ok: true, chargedHc: 0, reused: false, failed: true, source: "none", labels: [], subjects: [], unsupported: mapped.unsupported, note: failedNote, analysisKey, backgroundLuma };
  }
  const fresh = await ownedEditorAsset(ownerId, assetId);
  if (!fresh) return { ok: false, status: 404 };
  await writeMedia(fresh, {
    localVision: {
      key: analysisKey,
      model: "rtdetr",
      pad: SUBJECT_PAD,
      labels: mapped.labels,
      subjects: mapped.subjects,
      sampledAt: times,
      duration,
      backgroundLuma,
    },
  });
  return {
    ok: true,
    chargedHc: 0,
    reused: false,
    failed: false,
    source: mapped.source === "detected" ? "rtdetr" : "none",
    labels: mapped.labels,
    subjects: mapped.subjects,
    unsupported: mapped.unsupported,
    note: mapped.source === "detected"
      ? "Personen en belangrijke voorwerpen blijven vrij. Gezichten, handen, logo's en tekst die al in het beeld staat, worden niet apart herkend."
      : "Er is geen persoon of voorwerp herkend. Je kunt zelf een gebied aangeven.",
    analysisKey,
    backgroundLuma,
  };
}
