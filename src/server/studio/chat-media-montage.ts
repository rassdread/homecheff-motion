/**
 * Local chat montage of owned library media.
 * Reuses FFmpeg and private library storage. No provider call.
 */

import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { ingestCustomerMedia, resolveStoredMediaFile } from "@/server/studio/studio-2-media-store";

async function ownedBytes(ownerId: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string; title: string } | null> {
  const asset = await getLibraryAssetForOwner(assetId, ownerId);
  if (!asset) return null;
  if (asset.backingStore === "local_media") {
    const file = resolveStoredMediaFile(asset.storageKey, ownerId);
    if (!file) return null;
    return { bytes: await readFile(file), mimeType: asset.mimeType || "application/octet-stream", title: asset.title };
  }
  const stored = asset.downloadUrl?.trim() || asset.previewUrl?.trim() || "";
  if (!stored.startsWith("http")) return null;
  const upstream = await fetchStudioBlob(stored);
  if (!upstream.ok) return null;
  return { bytes: Buffer.from(await upstream.arrayBuffer()), mimeType: asset.mimeType || "application/octet-stream", title: asset.title };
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

export async function assembleOwnedChatMedia(input: {
  ownerId: string;
  videoAssetIds: string[];
  audioAssetId?: string | null;
}): Promise<
  | { ok: true; assetId: string; previewUrl: string; downloadUrl: string; chargedHc: 0; providerCalls: 0 }
  | { ok: false; code: string; status: number }
> {
  if (input.videoAssetIds.length < 1) return { ok: false, code: "MISSING_MEDIA", status: 422 };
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
    if (input.audioAssetId) {
      const audio = await ownedBytes(input.ownerId, input.audioAssetId);
      if (!audio) return { ok: false, code: "ASSET_NOT_OWNED", status: 403 };
      const audioPath = path.join(dir, "bed.bin");
      await writeFile(audioPath, audio.bytes);
      const mixed = path.join(dir, "mixed.mp4");
      await run(bins.ffmpegPath, [
        "-y", "-i", silent, "-i", audioPath,
        "-c:v", "copy", "-c:a", "aac", "-shortest", mixed,
      ]);
      output = mixed;
    }
    const bytes = await readFile(output);
    const stored = await ingestCustomerMedia({
      ownerId: input.ownerId,
      fileName: "studio-chat-montage.mp4",
      bytes,
    });
    if (!stored.ok) return { ok: false, code: stored.code, status: stored.status };
    return {
      ok: true,
      assetId: stored.asset.id,
      previewUrl: `/api/studio/library/media/${stored.asset.id}`,
      downloadUrl: `/api/studio/library/media/${stored.asset.id}?download=1`,
      chargedHc: 0,
      providerCalls: 0,
    };
  } catch {
    return { ok: false, code: "MONTAGE_FAILED", status: 500 };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
