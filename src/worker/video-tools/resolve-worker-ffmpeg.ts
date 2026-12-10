/**
 * Worker-only ffmpeg resolution (may use ffmpeg-static / ffprobe-static).
 * Import only from worker/video-worker.ts — never from Next.js app routes.
 */

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import {
  workerFfmpegSelectionPath,
  type WorkerFfmpegSelection,
} from "@/lib/ffmpeg/native-worker-ffmpeg";
import { runFfmpegCapture, ffmpegFiltersOutputIncludesAss, ffmpegFiltersOutputIncludesSubtitles } from "@/lib/video-ffmpeg-capability";

const require = createRequire(import.meta.url);

function loadFfmpegStaticPath(): string | null {
  try {
    const value = require("ffmpeg-static") as string | null | undefined;
    return typeof value === "string" && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

function loadFfprobeStaticPath(): string | null {
  try {
    const mod = require("ffprobe-static") as { path?: string } | string | null | undefined;
    if (typeof mod === "string" && mod.trim()) {
      return mod.trim();
    }
    if (mod && typeof mod === "object" && typeof mod.path === "string" && mod.path.trim()) {
      return mod.path.trim();
    }
    return null;
  } catch {
    return null;
  }
}

async function applyBuildSelection(): Promise<boolean> {
  try {
    const parsed = JSON.parse(await readFile(workerFfmpegSelectionPath(), "utf8")) as WorkerFfmpegSelection;
    if (!parsed.ffmpegPath || !parsed.ffprobePath) return false;
    if (!process.env.FFMPEG_PATH?.trim()) process.env.FFMPEG_PATH = parsed.ffmpegPath;
    if (!process.env.FFPROBE_PATH?.trim()) process.env.FFPROBE_PATH = parsed.ffprobePath;
    if (parsed.fontPath && !process.env.FFMPEG_FONT_PATH?.trim()) {
      process.env.FFMPEG_FONT_PATH = parsed.fontPath;
    }
    return true;
  } catch {
    return false;
  }
}

async function staticBinaryHasLibass(binary: string): Promise<boolean> {
  const filters = await runFfmpegCapture(binary, ["-filters"], { timeoutMs: 15_000 });
  return (
    filters.code === 0 &&
    ffmpegFiltersOutputIncludesSubtitles(filters.output) &&
    ffmpegFiltersOutputIncludesAss(filters.output)
  );
}

/**
 * Uses the binary chosen by the native worker build.
 * ffmpeg-static is only a fallback when that package itself has libass.
 */
export async function installWorkerFfmpegPaths(): Promise<void> {
  const selected = await applyBuildSelection();
  if (!selected) {
    const ffmpeg = loadFfmpegStaticPath();
    const ffprobe = loadFfprobeStaticPath();
    if (ffmpeg && !process.env.FFMPEG_PATH?.trim() && (await staticBinaryHasLibass(ffmpeg))) {
      process.env.FFMPEG_PATH = ffmpeg;
      if (ffprobe && !process.env.FFPROBE_PATH?.trim()) {
        process.env.FFPROBE_PATH = ffprobe;
      }
    }
  }
  await resolveFfmpegBinaries({ force: true });
}
