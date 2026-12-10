/**
 * Selects the FFmpeg binary the native Node worker will actually run.
 * Render native runtimes already include /usr/bin/ffmpeg. This script keeps that
 * binary when it has drawtext, subtitles, and ass. Otherwise it installs the
 * pinned GPL build into the project directory, which Render deploys with the slug.
 */
import { spawn } from "node:child_process";
import { access, chmod, constants, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  PINNED_DEJAVU_BOLD,
  PINNED_DEJAVU_SHA256,
  PINNED_DEJAVU_URL,
  PINNED_FFMPEG_SHA256,
  PINNED_FFMPEG_URL,
  NATIVE_WORKER_FFMPEG_DIR,
  ffprobePathForFfmpeg,
  sha256Hex,
  workerFfmpegSelectionPath,
  type WorkerFfmpegSelection,
} from "@/lib/ffmpeg/native-worker-ffmpeg";
import { checkVideoFfmpegCapability } from "@/lib/video-ffmpeg-capability";

async function readable(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function downloadVerified(url: string, sha256: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`download failed ${response.status} ${url}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const actual = sha256Hex(bytes);
  if (actual !== sha256) {
    throw new Error(`checksum mismatch for ${url}`);
  }
  return bytes;
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited ${code ?? 1}`));
    });
  });
}

async function findFile(dir: string, name: string): Promise<string | null> {
  const { readdir } = await import("node:fs/promises");
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await findFile(full, name);
      if (nested) return nested;
    } else if (entry.name === name) {
      return full;
    }
  }
  return null;
}

async function ensureFont(): Promise<void> {
  const report = await checkVideoFfmpegCapability();
  if (report.fontReadable) return;
  const root = path.join(process.cwd(), NATIVE_WORKER_FFMPEG_DIR);
  await mkdir(root, { recursive: true });
  const zipPath = path.join(root, "dejavu-fonts-ttf-2.37.zip");
  const bytes = await downloadVerified(PINNED_DEJAVU_URL, PINNED_DEJAVU_SHA256);
  await writeFile(zipPath, bytes);
  await run("unzip", ["-o", zipPath, "-d", root]);
  const bold = path.join(root, PINNED_DEJAVU_BOLD);
  await access(bold, constants.R_OK);
  process.env.FFMPEG_FONT_PATH = bold;
  console.info("[worker-ffmpeg] installed DejaVu Sans Bold");
}

async function installPinnedFfmpeg(): Promise<string> {
  if (process.platform !== "linux") {
    throw new Error("The native FFmpeg binary lacks libass, and the pinned build is Linux-only.");
  }
  const root = path.join(process.cwd(), NATIVE_WORKER_FFMPEG_DIR);
  await mkdir(root, { recursive: true });
  const archive = path.join(root, "ffmpeg-linux64-gpl.tar.xz");
  const bytes = await downloadVerified(PINNED_FFMPEG_URL, PINNED_FFMPEG_SHA256);
  await writeFile(archive, bytes);
  await run("tar", ["-xJf", archive, "-C", root]);
  const ffmpeg = await findFile(root, "ffmpeg");
  const ffprobe = ffmpeg ? ffprobePathForFfmpeg(ffmpeg) : null;
  if (!ffmpeg || !ffprobe || !(await readable(ffprobe))) {
    throw new Error("Pinned FFmpeg archive did not contain ffmpeg and ffprobe.");
  }
  await chmod(ffmpeg, 0o755);
  await chmod(ffprobe, 0o755);
  process.env.FFMPEG_PATH = ffmpeg;
  process.env.FFPROBE_PATH = ffprobe;
  console.info("[worker-ffmpeg] installed pinned GPL build");
  return ffmpeg;
}

async function writeSelection(): Promise<WorkerFfmpegSelection> {
  const report = await checkVideoFfmpegCapability();
  if (!report.ok || !report.ffmpegPath || !report.ffmpegVersion || !report.fontPath) {
    throw new Error(report.errors.join("; ") || "No FFmpeg with drawtext, subtitles, and ass.");
  }
  const ffprobePath = ffprobePathForFfmpeg(report.ffmpegPath);
  if (!(await readable(ffprobePath)) && !(await readable("ffprobe"))) {
    throw new Error(`ffprobe is not executable beside ${report.ffmpegPath}`);
  }
  const selection: WorkerFfmpegSelection = {
    ffmpegPath: report.ffmpegPath,
    ffprobePath: (await readable(ffprobePath)) ? ffprobePath : "ffprobe",
    fontPath: report.fontPath,
    ffmpegVersion: report.ffmpegVersion,
    hasDrawtext: true,
    hasSubtitles: true,
    hasAss: true,
  };
  const file = workerFfmpegSelectionPath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(selection, null, 2)}\n`);
  console.info("[worker-ffmpeg] selected", {
    ffmpegPath: selection.ffmpegPath,
    ffprobePath: selection.ffprobePath,
    ffmpegVersion: selection.ffmpegVersion,
    fontPath: selection.fontPath,
  });
  return selection;
}

async function main(): Promise<void> {
  await ensureFont();
  try {
    await writeSelection();
    return;
  } catch (error) {
    console.info("[worker-ffmpeg] native binary is not sufficient", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  await installPinnedFfmpeg();
  await writeSelection();
}

main().catch((error) => {
  console.error("[worker-ffmpeg]", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
