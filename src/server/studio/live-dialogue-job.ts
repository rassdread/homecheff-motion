/**
 * Local ffmpeg assembly for sequential dialogue.
 * Vercel has no ffmpeg, so trim, concat and Ken Burns stay on the worker.
 */

import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { persistLiveProductionBytes, readLiveLocalMedia, isLiveLocalMediaUrl } from "@/server/studio/live-local-media";
import { speechTurnWindows } from "@/lib/studio-live-speech-turns";

async function download(url: string): Promise<Buffer> {
  if (isLiveLocalMediaUrl(url)) return (await readLiveLocalMedia(url)).bytes;
  if (url.startsWith("/") || url.startsWith("file:")) {
    const local = url.startsWith("/studio/")
      ? path.join(process.cwd(), "public", url)
      : url.replace(/^file:\/\//, "");
    return readFile(local);
  }
  const res = await downloadStudioMedia(url);
  if (!res.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  return Buffer.from(await res.arrayBuffer());
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFMPEG_TIMEOUT"));
    }, 120_000);
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-2000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr || "FFMPEG_FAILED"));
    });
  });
}

async function probeSeconds(ffprobePath: string, file: string): Promise<number> {
  const output = await new Promise<string>((resolve, reject) => {
    const child = spawn(ffprobePath, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", () => resolve(stdout));
  });
  const value = Number.parseFloat(output.trim());
  return Number.isFinite(value) && value > 0 ? value : 0;
}

async function persist(ownerId: string, pathname: string, file: string, contentType: string): Promise<string> {
  const uploaded = await persistLiveProductionBytes({
    ownerId,
    pathname,
    body: await readFile(file),
    contentType,
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-dialogue", provider: "vercel_blob" },
  });
  return uploaded.url;
}

export async function assembleLiveDialogue(input: {
  userId: string;
  projectId: string;
  shotId: string;
  action: "concat-speech" | "trim-turn" | "concat-picture" | "website-clip";
  speechUrls?: string[];
  motionUrl?: string;
  pictureUrls?: string[];
  turnIndex?: number;
  turnSeconds?: number[];
  shotSeconds?: number;
  stillPaths?: string[];
}): Promise<{ url: string; seconds?: number; turnSeconds?: number[]; windowStart?: number; windowSeconds?: number }> {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  const dir = await mkdtemp(path.join(tmpdir(), "live-dialogue-"));
  try {
    if (input.action === "concat-speech") {
      const urls = input.speechUrls ?? [];
      if (!urls.length) throw new Error("SPEECH_TURNS_MISSING");
      const parts: string[] = [];
      const turnSeconds: number[] = [];
      for (const [index, url] of urls.entries()) {
        const src = path.join(dir, `turn-${index}.mp3`);
        await writeFile(src, await download(url));
        const wav = path.join(dir, `turn-${index}.wav`);
        await run(bins.ffmpegPath, ["-y", "-i", src, "-ar", "44100", "-ac", "1", wav]);
        turnSeconds.push(bins.ffprobeExists ? await probeSeconds(bins.ffprobePath, wav) : 1);
        parts.push(wav);
        if (index < urls.length - 1) {
          const gap = path.join(dir, `gap-${index}.wav`);
          await run(bins.ffmpegPath, ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", "0.12", gap]);
          parts.push(gap);
        }
      }
      const list = path.join(dir, "speech.txt");
      await writeFile(list, parts.map((file) => `file '${file}'`).join("\n"));
      const out = path.join(dir, "speech.wav");
      await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c:a", "pcm_s16le", out]);
      const url = await persist(input.userId, `studio/${input.userId}/live/${input.projectId}/${input.shotId}-speech.wav`, out, "audio/wav");
      return { url, seconds: bins.ffprobeExists ? await probeSeconds(bins.ffprobePath, out) : undefined, turnSeconds };
    }

    if (input.action === "trim-turn") {
      if (!input.motionUrl) throw new Error("MOTION_MISSING");
      const motion = path.join(dir, "motion.mp4");
      await writeFile(motion, await download(input.motionUrl));
      const windows = speechTurnWindows(input.turnSeconds ?? [input.shotSeconds ?? 5], input.shotSeconds ?? 5);
      const window = windows[input.turnIndex ?? 0] ?? windows[0]!;
      const duration = Math.max(1.05, window.duration);
      const start = Math.max(0, Math.min(window.start, Math.max(0, (input.shotSeconds ?? 5) - duration)));
      const out = path.join(dir, "turn.mp4");
      await run(bins.ffmpegPath, [
        "-y", "-ss", start.toFixed(3), "-i", motion, "-t", duration.toFixed(3),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", out,
      ]);
      const url = await persist(input.userId, `studio/${input.userId}/live/${input.projectId}/${input.shotId}-turn-${input.turnIndex ?? 0}.mp4`, out, "video/mp4");
      return { url, windowStart: window.start, windowSeconds: window.duration };
    }

    if (input.action === "concat-picture") {
      const urls = input.pictureUrls ?? [];
      if (!urls.length) throw new Error("PICTURE_TURNS_MISSING");
      const parts: string[] = [];
      for (const [index, url] of urls.entries()) {
        const src = path.join(dir, `pic-${index}.mp4`);
        await writeFile(src, await download(url));
        parts.push(src);
      }
      const list = path.join(dir, "picture.txt");
      await writeFile(list, parts.map((file) => `file '${file}'`).join("\n"));
      const out = path.join(dir, "picture.mp4");
      await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", out]);
      const url = await persist(input.userId, `studio/${input.userId}/live/${input.projectId}/${input.shotId}-lipsync.mp4`, out, "video/mp4");
      return { url };
    }

    const stills = (input.stillPaths?.length ? input.stillPaths : [
      "public/studio/affiliate-website/start.png",
      "public/studio/affiliate-website/signup.png",
      "public/studio/affiliate-website/share.png",
      "public/studio/affiliate-website/commissions.png",
    ]).map((still) => path.isAbsolute(still) ? still : path.join(process.cwd(), still));
    const seconds = Math.max(4, input.shotSeconds ?? 7);
    const each = seconds / stills.length;
    const clips: string[] = [];
    for (const [index, still] of stills.entries()) {
      const clip = path.join(dir, `site-${index}.mp4`);
      await run(bins.ffmpegPath, [
        "-y", "-loop", "1", "-i", still, "-t", each.toFixed(3),
        "-vf", `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,setsar=1`,
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", clip,
      ]);
      clips.push(clip);
    }
    const list = path.join(dir, "site.txt");
    await writeFile(list, clips.map((file) => `file '${file}'`).join("\n"));
    const out = path.join(dir, "site.mp4");
    await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", out]);
    const url = await persist(input.userId, `studio/${input.userId}/live/${input.projectId}/${input.shotId}-website.mp4`, out, "video/mp4");
    return { url, seconds };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
