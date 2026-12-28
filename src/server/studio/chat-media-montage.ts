/**
 * Local chat montage of owned library media.
 * Reuses FFmpeg and private library storage. No provider call.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { requestWorkerChatMontage, requestWorkerReuseMedia } from "@/lib/video-worker-client";
import { persistLiveProductionBytes, readLiveLocalMedia } from "@/server/studio/live-local-media";
import { resolveCustomerSuppliedMediaUrl } from "@/server/studio/owned-media";
import { getLibraryAssetForOwner, upsertLibraryAsset } from "@/server/studio-library/library-asset-service";
import { ingestCustomerMedia, resolveStoredMediaFile } from "@/server/studio/studio-2-media-store";

function extensionFor(mimeType: string, fallback: string): string {
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("quicktime") || mimeType.includes("mov")) return "mov";
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return "mp3";
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return fallback;
  return fallback;
}

async function bytesFromStored(ownerId: string, stored: string): Promise<Buffer | null> {
  const value = stored.trim();
  if (!value) return null;
  if (value.startsWith("/api/studio/live-local-media/")) {
    const media = await readLiveLocalMedia(value).catch(() => null);
    return media?.bytes ?? null;
  }
  const resolved = value.startsWith("https://")
    ? value
    : value.startsWith("/api/studio/")
      ? await resolveCustomerSuppliedMediaUrl(ownerId, value)
      : null;
  if (!resolved) return null;
  const upstream = await fetchStudioBlob(resolved);
  if (!upstream.ok) return null;
  return Buffer.from(await upstream.arrayBuffer());
}

export async function readOwnedChatMediaBytes(ownerId: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string; title: string } | null> {
  return ownedBytes(ownerId, assetId);
}

async function ownedBytes(ownerId: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string; title: string } | null> {
  const asset = await getLibraryAssetForOwner(assetId, ownerId);
  if (!asset) return null;
  if (asset.backingStore === "local_media") {
    const file = resolveStoredMediaFile(asset.storageKey, ownerId);
    if (file) {
      const bytes = await readFile(file).catch(() => null);
      if (bytes) return { bytes, mimeType: asset.mimeType || "application/octet-stream", title: asset.title };
    }
  }
  for (const stored of [asset.downloadUrl, asset.previewUrl, asset.storageKey, `/api/studio/library/media/${asset.id}`]) {
    const bytes = await bytesFromStored(ownerId, stored || "");
    if (bytes) return { bytes, mimeType: asset.mimeType || "application/octet-stream", title: asset.title };
  }
  return null;
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr = `${stderr}${String(chunk)}`.slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr || "FFMPEG_FAILED"));
    });
  });
}

async function persistMontageLibraryAsset(input: {
  ownerId: string;
  bytes: Buffer;
  blobUrl?: string;
  storageKey?: string;
}): Promise<{ ok: true; assetId: string; previewUrl: string; downloadUrl: string } | { ok: false; code: string; status: number }> {
  if (input.blobUrl && input.storageKey) {
    const hash = createHash("sha256").update(input.bytes).digest("hex");
    const asset = await upsertLibraryAsset({
      ownerId: input.ownerId,
      family: "video",
      category: "video",
      title: "studio-chat-montage",
      origin: "derived",
      previewUrl: input.blobUrl,
      downloadUrl: input.blobUrl,
      storageKey: input.storageKey,
      mimeType: "video/mp4",
      backingStore: "blob_manifest",
      sourceKind: "chat_montage",
      sourceId: hash,
    });
    return {
      ok: true,
      assetId: asset.id,
      previewUrl: `/api/studio/library/media/${asset.id}`,
      downloadUrl: `/api/studio/library/media/${asset.id}?download=1`,
    };
  }
  const stored = await ingestCustomerMedia({
    ownerId: input.ownerId,
    fileName: "studio-chat-montage.mp4",
    bytes: input.bytes,
  });
  if (!stored.ok) return { ok: false, code: stored.code, status: stored.status };
  return {
    ok: true,
    assetId: stored.asset.id,
    previewUrl: `/api/studio/library/media/${stored.asset.id}`,
    downloadUrl: `/api/studio/library/media/${stored.asset.id}?download=1`,
  };
}

export async function assembleOwnedChatMedia(input: {
  ownerId: string;
  videoAssetIds: string[];
  audioAssetId?: string | null;
  musicAssetId?: string | null;
  sfxAssetId?: string | null;
  musicVolume?: number;
  ducking?: boolean;
  localOnly?: boolean;
}): Promise<
  | { ok: true; assetId: string; previewUrl: string; downloadUrl: string; chargedHc: 0; providerCalls: 0 }
  | { ok: false; code: string; status: number }
> {
  if (input.videoAssetIds.length < 1) return { ok: false, code: "MISSING_MEDIA", status: 422 };
  const extraMix = Boolean(input.musicAssetId || input.sfxAssetId || input.ducking);
  if (isVideoRenderWorkerMode() && extraMix && input.localOnly !== true) {
    const worker = await requestWorkerChatMontage({
      userId: input.ownerId,
      videoAssetIds: input.videoAssetIds,
      audioAssetId: input.audioAssetId ?? null,
      musicAssetId: input.musicAssetId ?? null,
      sfxAssetId: input.sfxAssetId ?? null,
      musicVolume: input.musicVolume,
      ducking: input.ducking === true,
    });
    if (worker.ok === true && typeof worker.assetId === "string") {
      return {
        ok: true,
        assetId: worker.assetId,
        previewUrl: typeof worker.previewUrl === "string" ? worker.previewUrl : `/api/studio/library/media/${worker.assetId}`,
        downloadUrl: typeof worker.downloadUrl === "string" ? worker.downloadUrl : `/api/studio/library/media/${worker.assetId}?download=1`,
        chargedHc: 0,
        providerCalls: 0,
      };
    }
    return {
      ok: false,
      code: typeof worker.code === "string" ? worker.code : "WORKER_CHAT_MONTAGE_FAILED",
      status: typeof worker.status === "number" ? worker.status : 503,
    };
  }
  if (isVideoRenderWorkerMode() && !extraMix && input.localOnly !== true) {
    const imageKeys: string[] = [];
    for (const [index, assetId] of input.videoAssetIds.entries()) {
      const owned = await ownedBytes(input.ownerId, assetId);
      if (!owned) return { ok: false, code: "ASSET_NOT_OWNED", status: 403 };
      const ext = extensionFor(owned.mimeType, "mp4");
      const pathname = `production/${input.ownerId}/chat-montage-${Date.now()}-${index}.${ext}`;
      await persistLiveProductionBytes({
        ownerId: input.ownerId,
        pathname,
        body: owned.bytes,
        contentType: owned.mimeType || "video/mp4",
        addRandomSuffix: false,
        allowOverwrite: true,
        context: { uploadTarget: "chat-montage", provider: "local" },
      });
      imageKeys.push(pathname);
    }
    let musicKey: string | null = null;
    if (input.audioAssetId) {
      const audio = await ownedBytes(input.ownerId, input.audioAssetId);
      if (!audio) return { ok: false, code: "ASSET_NOT_OWNED", status: 403 };
      const ext = extensionFor(audio.mimeType, "mp3");
      musicKey = `production/${input.ownerId}/chat-montage-audio-${Date.now()}.${ext}`;
      await persistLiveProductionBytes({
        ownerId: input.ownerId,
        pathname: musicKey,
        body: audio.bytes,
        contentType: audio.mimeType || "audio/mpeg",
        addRandomSuffix: false,
        allowOverwrite: true,
        context: { uploadTarget: "chat-montage-audio", provider: "local" },
      });
    }
    const worker = await requestWorkerReuseMedia({
      userId: input.ownerId,
      prompt: "Voeg deze bestaande fragmenten samen. Genereer geen nieuwe media.",
      settings: {
        imageKeys,
        voiceKey: null,
        musicKey,
        subtitleText: null,
        endCardText: null,
        musicVolume: 0.34,
        endCardSeconds: 2,
      },
    });
    if (worker.ok !== true) {
      return { ok: false, code: typeof worker.code === "string" ? worker.code : "WORKER_REUSE_FAILED", status: 503 };
    }
    const exportUrl = typeof worker.exportUrl === "string" ? worker.exportUrl : "";
    const storageKey = typeof worker.storageKey === "string" ? worker.storageKey : "";
    if (!exportUrl || worker.status === "running") {
      return { ok: false, code: worker.status === "running" ? "WORKER_BUSY" : "MONTAGE_FAILED", status: 503 };
    }
    const upstream = await fetchStudioBlob(exportUrl);
    if (!upstream.ok) return { ok: false, code: "MONTAGE_FAILED", status: 500 };
    const bytes = Buffer.from(await upstream.arrayBuffer());
    const stored = await persistMontageLibraryAsset({
      ownerId: input.ownerId,
      bytes,
      blobUrl: exportUrl,
      storageKey: storageKey || undefined,
    });
    if (!stored.ok) return stored;
    return { ...stored, chargedHc: 0, providerCalls: 0 };
  }
  const bins = await resolveFfmpegBinaries().catch(() => null);
  if (!bins?.ffmpegExists) return { ok: false, code: "FFMPEG_MISSING", status: 503 };
  const dir = await mkdtemp(path.join(tmpdir(), "hc-chat-montage-"));
  try {
    const clips: string[] = [];
    for (const [index, assetId] of input.videoAssetIds.entries()) {
      const owned = await ownedBytes(input.ownerId, assetId);
      if (!owned) return { ok: false, code: "ASSET_NOT_OWNED", status: 403 };
      const file = path.join(dir, `clip-${index}.mp4`);
      await writeFile(file, owned.bytes);
      const normalized = path.join(dir, `norm-${index}.mp4`);
      await run(bins.ffmpegPath, [
        "-y", "-i", file,
        "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=24,format=yuv420p",
        "-c:v", "libx264", "-an", normalized,
      ]);
      clips.push(normalized);
    }
    const list = path.join(dir, "concat.txt");
    await writeFile(list, clips.map((file) => `file '${file.replace(/'/g, "'\\''")}'`).join("\n"));
    const silent = path.join(dir, "silent.mp4");
    await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent]);
    let output = silent;
    const tracks: Array<{ id: string; role: "voice" | "music" | "sfx" }> = [];
    if (input.audioAssetId) tracks.push({ id: input.audioAssetId, role: "voice" });
    if (input.musicAssetId) tracks.push({ id: input.musicAssetId, role: "music" });
    if (input.sfxAssetId) tracks.push({ id: input.sfxAssetId, role: "sfx" });
    if (tracks.length) {
      const mixed = path.join(dir, "mixed.mp4");
      const args = ["-y", "-i", silent];
      const filters: string[] = [];
      for (const [index, track] of tracks.entries()) {
        const audio = await ownedBytes(input.ownerId, track.id);
        if (!audio) return { ok: false, code: "ASSET_NOT_OWNED", status: 403 };
        const audioPath = path.join(dir, `audio-${index}.bin`);
        await writeFile(audioPath, audio.bytes);
        args.push("-i", audioPath);
        const volume = track.role === "music" ? (input.musicVolume ?? 0.28) : track.role === "sfx" ? 0.7 : 1;
        filters.push(`[${index + 1}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${volume}[a${index}]`);
      }
      if (input.ducking && input.audioAssetId && input.musicAssetId) {
        const voiceIndex = tracks.findIndex((track) => track.role === "voice");
        const musicIndex = tracks.findIndex((track) => track.role === "music");
        filters.push(`[a${voiceIndex}]asplit=2[voice][voicesc]`);
        filters.push(`[a${musicIndex}][voicesc]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=250[ducked]`);
        const mixInputs = tracks.map((track, index) => {
          if (track.role === "music") return "[ducked]";
          if (track.role === "voice") return "[voice]";
          return `[a${index}]`;
        }).join("");
        filters.push(`${mixInputs}amix=inputs=${tracks.length}:duration=longest[aout]`);
      } else {
        filters.push(`${tracks.map((_, index) => `[a${index}]`).join("")}amix=inputs=${tracks.length}:duration=longest[aout]`);
      }
      args.push("-filter_complex", filters.join(";"), "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-shortest", mixed);
      await run(bins.ffmpegPath, args);
      output = mixed;
    }
    const bytes = await readFile(output);
    const stored = await persistMontageLibraryAsset({ ownerId: input.ownerId, bytes });
    if (!stored.ok) return stored;
    return {
      ok: true,
      assetId: stored.assetId,
      previewUrl: stored.previewUrl,
      downloadUrl: stored.downloadUrl,
      chargedHc: 0,
      providerCalls: 0,
    };
  } catch (error) {
    console.error("[chat-montage]", error instanceof Error ? error.message : error);
    return { ok: false, code: "MONTAGE_FAILED", status: 500 };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
