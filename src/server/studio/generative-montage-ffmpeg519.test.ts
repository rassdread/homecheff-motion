/**
 * Full comedy montage on the FFmpeg 5.1.9 build that matches the Render worker.
 * Uses the paid project assets already stored for cmxjiihvr0001p20292yody8e.
 * It does not call a provider and it does not charge HC.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { prisma } from "@/lib/prisma";
import { buildComedyProductionQuote } from "@/lib/studio-generative-chat";
import { assembleComedyMontage, buildComedySharedTimeline } from "@/lib/studio-generative-montage";
import {
  assertExportDuration,
  assertHoldDuration,
  COMEDY_EXPORT_SLACK_SECONDS,
  COMEDY_STREAM_SLACK_SECONDS,
  probeMediaDurations,
  readComedyRunState,
  rejectUnboundedPicture,
  removeMontageWorkDir,
  renderComedyMontageFile,
} from "@/server/studio/generative-montage-production";

const FFMPEG = process.env.HC_FFMPEG_519 ?? "/tmp/ffmpeg519/bin/ffmpeg";
const FFPROBE = process.env.HC_FFPROBE_519 ?? "/tmp/ffmpeg519/bin/ffprobe";
const FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf";
const PROJECT_ID = "cmxjiihvr0001p20292yody8e";

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

function run(binary: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${binary} ${code} ${stderr.slice(-300)}`))));
  });
}

async function download(url: string, dest: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`ASSET_UNAVAILABLE ${response.status}`);
  await writeFile(dest, Buffer.from(await response.arrayBuffer()));
}

async function windowRms(file: string, start: number, seconds: number): Promise<number> {
  const audio = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const child = spawn(
      FFMPEG,
      [
        "-v",
        "error",
        "-ss",
        start.toFixed(3),
        "-t",
        seconds.toFixed(3),
        "-i",
        file,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-f",
        "s16le",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    child.stdout.on("data", (chunk) => chunks.push(chunk as Buffer));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`rms ${code}`))));
  });
  const count = Math.floor(audio.length / 2);
  if (count === 0) return 0;
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const sample = audio.readInt16LE(index * 2);
    sum += sample * sample;
  }
  return Math.sqrt(sum / count);
}

async function rawFrame(file: string, at: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let stderr = "";
    const child = spawn(
      FFMPEG,
      ["-y", "-ss", at.toFixed(3), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    child.stdout.on("data", (chunk) => chunks.push(chunk as Buffer));
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`frame ${code} ${stderr.slice(-300)}`))
    );
  });
}

function uniqueSampleCount(bytes: Buffer): number {
  const seen = new Set<number>();
  for (let index = 0; index < bytes.length; index += 97) seen.add(bytes[index] ?? 0);
  return seen.size;
}

test("ffmpeg 5.1.9 mounts the paid comedy and refuses a 600 second bed", { timeout: 600_000 }, async (t) => {
  if (!(await exists(FFMPEG)) || !(await exists(FFPROBE)) || !(await exists(FONT)) || !process.env.DATABASE_URL) {
    t.skip("ffmpeg 5.1.9 or the project database is not available");
    return;
  }
  process.env.FFMPEG_PATH = FFMPEG;
  process.env.FFPROBE_PATH = FFPROBE;
  process.env.FFMPEG_FONT_PATH = FONT;
  await resolveFfmpegBinaries({ force: true });

  const scratch = await mkdtemp(path.join(os.tmpdir(), "hc-comedy-519-"));
  try {
    const short = path.join(scratch, "short.mp4");
    const unbounded = path.join(scratch, "unbounded.mp4");
    await run(FFMPEG, ["-y", "-f", "lavfi", "-i", "color=c=red:s=320x320:d=1", "-an", short]);
    await run(FFMPEG, [
      "-y",
      "-i",
      short,
      "-filter_complex",
      "[0:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30[v];anullsrc=r=44100:cl=stereo,atrim=0:600[a]",
      "-map",
      "[v]",
      "-map",
      "[a]",
      "-shortest",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ar",
      "44100",
      "-ac",
      "2",
      unbounded,
    ]);
    const unboundedDurations = await probeMediaDurations(unbounded);
    assert.ok(unboundedDurations?.video && unboundedDurations.video < 2);
    assert.ok((unboundedDurations.audio ?? 0) > 500);
    console.info(
      `unbounded bed video=${unboundedDurations.video.toFixed(3)} audio=${(unboundedDurations.audio ?? 0).toFixed(3)} format=${(unboundedDurations.format ?? 0).toFixed(3)}`
    );
    await assert.rejects(
      () => rejectUnboundedPicture(unbounded, "nl-lipsync-rasta-grown"),
      /PICTURE_AUDIO_TOO_LONG:nl-lipsync-rasta-grown/
    );
    assert.throws(() => assertHoldDuration("hold-before-punchline", 0.8, 600), /HOLD_DURATION_MISMATCH/);
    assert.throws(
      () => assertExportDuration({ video: 600, audio: 600, format: 600, timeline: 40 }),
      /EXPORT_DURATION_MISMATCH/
    );

    const project = await prisma.animationProject.findUnique({
      where: { id: PROJECT_ID },
      select: { studioHandoffJson: true },
    });
    const state = readComedyRunState(project?.studioHandoffJson);
    assert.ok(state);
    assert.equal(state.spentHc, 990);
    assert.equal(state.quoteId, "653920f734ec8c81");
    const results: Record<string, { videoUrl?: string; audioUrl?: string; durationSeconds?: number }> = {};
    for (const [id, step] of Object.entries(state.steps)) {
      if (step.status !== "done") continue;
      const row: { videoUrl?: string; audioUrl?: string; durationSeconds?: number } = {
        durationSeconds: step.durationSeconds,
      };
      if (step.videoUrl) {
        const dest = path.join(scratch, `${id}.src.mp4`);
        await download(step.videoUrl, dest);
        row.videoUrl = dest;
      }
      if (step.audioUrl) {
        const dest = path.join(scratch, `${id}.src.bin`);
        await download(step.audioUrl, dest);
        row.audioUrl = dest;
      }
      results[id] = row;
    }

    const quote = buildComedyProductionQuote("nl");
    const spokenByVoiceId = Object.fromEntries(
      quote.lines
        .filter((line) => line.action === "voice_generation" && line.spokenText)
        .map((line) => [line.id, line.spokenText as string])
    );
    const rendered = await renderComedyMontageFile({
      lines: quote.lines,
      results,
      spokenByVoiceId,
      endCardText: quote.endCard,
      endCardSeconds: state.endCardSeconds,
      musicVolume: state.musicVolume,
      includeClean: true,
    });

    const names = await readdir(rendered.workDir);
    const norms = names.filter((name) => name.endsWith(".norm.mp4"));
    assert.equal(norms.length, 8);
    for (const name of norms) {
      const durations = await probeMediaDurations(path.join(rendered.workDir, name));
      assert.ok(durations?.video && durations.audio && durations.format, name);
      assert.ok(durations.audio <= durations.video + COMEDY_STREAM_SLACK_SECONDS, `${name} audio ${durations.audio}`);
      assert.ok(durations.format <= durations.video + COMEDY_STREAM_SLACK_SECONDS, `${name} format ${durations.format}`);
      assert.ok(durations.audio < 30, `${name} audio ${durations.audio}`);
      console.info(
        `${name} video=${durations.video.toFixed(3)} audio=${durations.audio.toFixed(3)} format=${durations.format.toFixed(3)}`
      );
    }

    for (const [file, expected] of [
      ["hold-before-punchline.mp4", 0.8],
      ["hold-after-punchline.mp4", 0.6],
    ] as const) {
      const durations = await probeMediaDurations(path.join(rendered.workDir, file));
      assert.ok(durations?.video);
      assert.ok(Math.abs(durations.video - expected) <= COMEDY_STREAM_SLACK_SECONDS, `${file} ${durations.video}`);
      assert.ok(durations.audio && durations.audio <= durations.video + COMEDY_STREAM_SLACK_SECONDS);
      console.info(`${file} video=${durations.video.toFixed(3)} audio=${durations.audio.toFixed(3)}`);
    }

    const freeze = await readFile(path.join(rendered.workDir, "hold-before-punchline-001.png"));
    assert.equal(freeze.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.ok(freeze.length > 10_000);
    const freezePixels = await rawFrame(path.join(rendered.workDir, "hold-before-punchline-001.png"), 0);
    assert.ok(freezePixels.length > 1000);
    assert.ok(uniqueSampleCount(freezePixels) > 16, "freeze frame has no picture detail");

    const plan = assembleComedyMontage({ lines: quote.lines, results });
    const timeline = buildComedySharedTimeline({
      plan,
      spokenByVoiceId,
      endCardText: quote.endCard,
      endCardSeconds: state.endCardSeconds,
    });
    const basket = plan.picture.find((segment) => segment.id === "nl-motion-tomato-basket");
    const hold = plan.picture.find((segment) => segment.id === "hold-before-punchline");
    assert.ok(basket && hold);
    const basketRms = await windowRms(rendered.outputPath, basket.startSeconds, 0.45);
    const holdRms = await windowRms(rendered.outputPath, hold.startSeconds + 0.15, 0.4);
    console.info(`basket-join rms=${basketRms.toFixed(1)} hold rms=${holdRms.toFixed(1)}`);
    assert.ok(basketRms > 40, `music hole at the basket join rms=${basketRms.toFixed(1)}`);
    assert.ok(holdRms < 40, `punchline hold is no longer silent rms=${holdRms.toFixed(1)}`);
    assert.equal(rendered.subtitleCues?.length, 6);
    assert.ok(rendered.cleanPath);
    const clean = await probeMediaDurations(rendered.cleanPath);
    assert.ok(clean?.video && Math.abs(clean.video - timeline.durationSeconds) <= COMEDY_EXPORT_SLACK_SECONDS);
    const exported = await probeMediaDurations(rendered.outputPath);
    assert.ok(exported?.video && exported.audio && exported.format);
    assert.ok(Math.abs(exported.video - timeline.durationSeconds) <= COMEDY_EXPORT_SLACK_SECONDS);
    assert.ok(exported.audio <= exported.video + COMEDY_STREAM_SLACK_SECONDS);
    assert.ok(exported.format <= exported.video + COMEDY_STREAM_SLACK_SECONDS);
    assert.ok(exported.video > 15 && exported.video < 90, `export ${exported.video}`);
    console.info(
      `export video=${exported.video.toFixed(3)} audio=${exported.audio.toFixed(3)} format=${exported.format.toFixed(3)} timeline=${timeline.durationSeconds.toFixed(3)}`
    );

    const picture = await rawFrame(rendered.outputPath, 0.2);
    const ending = await rawFrame(rendered.outputPath, Math.max(0, exported.video - 0.4));
    assert.ok(picture.length > 1000 && uniqueSampleCount(picture) > 16);
    assert.ok(ending.length > 1000 && uniqueSampleCount(ending) > 8);
    const audio = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const child = spawn(
        FFMPEG,
        ["-y", "-i", rendered.outputPath, "-t", "0.25", "-vn", "-f", "s16le", "-ac", "1", "pipe:1"],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
      child.stdout.on("data", (chunk) => chunks.push(chunk as Buffer));
      child.on("error", reject);
      child.on("exit", (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`audio ${code}`))));
    });
    assert.ok(audio.length > 1000);

    await removeMontageWorkDir(rendered.workDir);
  } finally {
    await rm(scratch, { recursive: true, force: true });
    await prisma.$disconnect();
  }
});
