import { createHash } from "node:crypto";
import path from "node:path";

/** Project-local runtime selected by the native worker build. Not committed. */
export const NATIVE_WORKER_FFMPEG_DIR = "vendor/worker-ffmpeg";

/**
 * GPL static build used only when the Render native `/usr/bin/ffmpeg` lacks libass.
 * Pinned to BtbN autobuild-2026-12-09-12-43. The native runtime binary is preferred.
 */
export const PINNED_FFMPEG_URL =
  "https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-09-12-43/ffmpeg-N-129746-g840e827cc0-linux64-gpl.tar.xz";
export const PINNED_FFMPEG_SHA256 =
  "08e71dfce0564715ce14d7d7d439e3808c605a8369adceeca53578498d058964";

/** DejaVu 2.37, used only when the native font path is not readable. */
export const PINNED_DEJAVU_URL =
  "https://github.com/dejavu-fonts/dejavu-fonts/releases/download/version_2_37/dejavu-fonts-ttf-2.37.zip";
export const PINNED_DEJAVU_SHA256 =
  "7576310b219e04159d35ff61dd4a4ec4cdba4f35c00e002a136f00e96a908b0a";
export const PINNED_DEJAVU_BOLD = "dejavu-fonts-ttf-2.37/ttf/DejaVuSans-Bold.ttf";

export type WorkerFfmpegSelection = {
  ffmpegPath: string;
  ffprobePath: string;
  fontPath: string;
  ffmpegVersion: string;
  hasDrawtext: true;
  hasSubtitles: true;
  hasAss: true;
};

export function workerFfmpegSelectionPath(root = process.cwd()): string {
  return path.join(root, NATIVE_WORKER_FFMPEG_DIR, "selection.json");
}

export function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function ffprobePathForFfmpeg(ffmpegPath: string): string {
  if (ffmpegPath.endsWith("ffmpeg")) {
    return `${ffmpegPath.slice(0, -"ffmpeg".length)}ffprobe`;
  }
  return "ffprobe";
}
