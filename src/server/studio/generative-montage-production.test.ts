import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import test from "node:test";
import { buildComedyProductionQuote } from "@/lib/studio-generative-chat";
import { COMEDY_PICTURE_ORDER } from "@/lib/studio-generative-montage";
import {
  comedyStateAfterMontageFailure,
  probeMediaDurations,
  removeMontageWorkDir,
  renderComedyMontageFile,
  COMEDY_STREAM_SLACK_SECONDS,
} from "@/server/studio/generative-montage-production";
import { probeVideoSegment } from "@/server/instant-premium/segment-transition";

const FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg";
const FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf";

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
    const child = spawn(binary, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${binary} ${code}`))));
  });
}

async function pixel(file: string, at: number): Promise<{ r: number; g: number; b: number }> {
  const probed = await probeVideoSegment(file);
  const width = probed?.width ?? 1080;
  const height = probed?.height ?? 1920;
  const x = Math.floor(width / 2);
  const y = Math.floor(height / 2);
  const bytes = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let stderr = "";
    const child = spawn(
      FFMPEG,
      [
        "-y",
        "-ss",
        at.toFixed(3),
        "-i",
        file,
        "-frames:v",
        "1",
        "-vf",
        `crop=2:2:${x}:${y}`,
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    child.stdout.on("data", (chunk) => chunks.push(chunk as Buffer));
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`pixel ${code} ${stderr.slice(-400)}`))
    );
  });
  return { r: bytes[0] ?? 0, g: bytes[1] ?? 0, b: bytes[2] ?? 0 };
}

test("a refused montage keeps the paid assets and does not complete an export", () => {
  const state = {
    quoteId: "653920f734ec8c81",
    maxHc: 990,
    spentHc: 990,
    stillHc: 48,
    providerUsd: 2.36,
    musicVolume: 0.22,
    endCardSeconds: 2,
    prompt: "comedy",
    exportUrl: "https://earlier.example/export.mp4",
    plates: { garden: "garden-plate", basket: "basket-plate", cheff: "cheff-plate" },
    steps: {
      "nl-voice-rasta-discovery": { status: "done" as const, hc: 8, audioUrl: "voice-kept" },
      "nl-motion-garden-discovery": { status: "done" as const, hc: 160, videoUrl: "motion-kept" },
    },
  };
  const next = comedyStateAfterMontageFailure(
    state,
    "PICTURE_AUDIO_TOO_LONG:nl-lipsync-rasta-grown video=2.200 audio=600.000 format=600.000",
    "2026-12-13T02:40:00.000Z"
  );
  assert.equal(next.exportUrl, state.exportUrl);
  assert.equal(next.spentHc, 990);
  assert.equal(next.stillHc, 48);
  assert.equal(next.steps["nl-voice-rasta-discovery"]?.audioUrl, "voice-kept");
  assert.equal(next.steps["nl-motion-garden-discovery"]?.videoUrl, "motion-kept");
  assert.equal(next.plates?.cheff, "cheff-plate");
  assert.equal(next.montageDiagnostic?.registeredCompleted, false);
  assert.match(next.montageDiagnostic?.code ?? "", /PICTURE_AUDIO_TOO_LONG/);
});

test("motion and lipsync pictures survive the comedy montage", async (t) => {
  if (!(await exists(FFMPEG)) || !(await exists(FONT))) {
    t.skip("ffmpeg-full is not installed");
    return;
  }
  process.env.FFMPEG_PATH = FFMPEG;
  process.env.FFMPEG_FONT_PATH = FONT;
  const dir = await mkdtemp(path.join(os.tmpdir(), "hc-comedy-proof-"));
  try {
    const quote = buildComedyProductionQuote("nl");
    const results: Record<string, { videoUrl?: string; audioUrl?: string; durationSeconds?: number }> = {};
    const colors = ["red", "green", "green", "green", "green", "green", "green", "blue"];
    for (let index = 0; index < COMEDY_PICTURE_ORDER.length; index += 1) {
      const shot = COMEDY_PICTURE_ORDER[index]!;
      const file = path.join(dir, `${shot.id}.mp4`);
      const silent = index === 0;
      await run(
        FFMPEG,
        silent
          ? [
              "-y",
              "-f",
              "lavfi",
              "-i",
              `color=c=${colors[index]}:s=320x568:d=0.6`,
              "-c:v",
              "libx264",
              "-pix_fmt",
              "yuv420p",
              "-an",
              file,
            ]
          : [
              "-y",
              "-f",
              "lavfi",
              "-i",
              `color=c=${colors[index]}:s=320x568:d=0.6`,
              "-f",
              "lavfi",
              "-i",
              "anullsrc=r=44100:cl=stereo",
              "-shortest",
              "-c:v",
              "libx264",
              "-pix_fmt",
              "yuv420p",
              "-c:a",
              "aac",
              file,
            ]
      );
      results[shot.id] = { videoUrl: file, durationSeconds: 0.6 };
    }
    let tone = 220;
    for (const line of quote.lines) {
      if (line.action !== "voice_generation" && line.action !== "music_generation") continue;
      const file = path.join(dir, `${line.id}.wav`);
      const seconds = line.action === "music_generation" ? 8 : 0.6;
      await run(FFMPEG, ["-y", "-f", "lavfi", "-i", `sine=frequency=${tone}:duration=${seconds}`, file]);
      results[line.id] = { audioUrl: file, durationSeconds: seconds };
      tone += 40;
    }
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
      endCardSeconds: 2,
      musicVolume: 0.34,
    });
    const probed = await probeVideoSegment(rendered.outputPath);
    assert.ok(probed);
    assert.ok(probed.durationSec > 8);
    assert.ok(probed.durationSec < 20);
    const streams = await probeMediaDurations(rendered.outputPath);
    assert.ok(streams?.video && streams.audio && streams.format);
    assert.ok(streams.audio <= streams.video + COMEDY_STREAM_SLACK_SECONDS);
    assert.ok(streams.format <= streams.video + COMEDY_STREAM_SLACK_SECONDS);
    const opening = await pixel(rendered.outputPath, 0.15);
    const closing = await pixel(rendered.outputPath, probed.durationSec - 2.3);
    assert.ok(opening.r > 180 && opening.b < 80, `opening picture ${opening.r},${opening.g},${opening.b}`);
    assert.ok(closing.b > 180 && closing.r < 80, `closing picture ${closing.r},${closing.g},${closing.b}`);
    await removeMontageWorkDir(rendered.workDir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
