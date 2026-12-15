/**
 * Timing comes from the preset duration and any measured audio length.
 * The customer does not set milliseconds. L-cut rendering is a local fixture,
 * not the comedy planner.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export type CreativeTimingPlan = {
  clipSeconds: 5 | 8 | 12;
  segments: number;
  audioLeadSeconds: number;
  audioTailSeconds: number;
  transition: "hard-cut" | "j-cut" | "l-cut";
  lCutExecutedInPlanner: false;
  customerConfiguresMilliseconds: false;
};

export function planCreativeTiming(input: {
  durationSeconds: number;
  segments: number;
  spokenSeconds?: number;
  previousHasSpeech?: boolean;
  nextHasSpeech?: boolean;
}): CreativeTimingPlan {
  const clipSeconds: 5 | 8 | 12 = input.durationSeconds >= 12 ? 12 : input.durationSeconds >= 8 ? 8 : 5;
  const spoken = input.spokenSeconds ?? 0;
  const lead = input.nextHasSpeech ? Math.min(0.25, Math.max(0, clipSeconds - spoken)) : 0;
  const tail = input.previousHasSpeech && !input.nextHasSpeech ? 0.2 : 0;
  return {
    clipSeconds,
    segments: Math.max(1, input.segments),
    audioLeadSeconds: lead,
    audioTailSeconds: tail,
    transition: input.nextHasSpeech ? "j-cut" : tail > 0 ? "l-cut" : "hard-cut",
    lCutExecutedInPlanner: false,
    customerConfiguresMilliseconds: false,
  };
}

function run(command: string, args: string[]): void {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `${command} failed`);
  }
}

export function renderLocalOverlapFixture(dir: string, kind: "j-cut" | "l-cut"): {
  outputPath: string;
  durationSeconds: number;
  channels: number;
} {
  const first = join(dir, "first.mp4");
  const second = join(dir, "second.mp4");
  const tone = join(dir, "tone.m4a");
  const output = join(dir, `${kind}.mp4`);
  run("ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=black:s=320x180:d=2", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", first]);
  run("ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=green:s=320x180:d=2", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", second]);
  run("ffmpeg", ["-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=2:sample_rate=44100", "-c:a", "aac", tone]);
  const audioChain =
    kind === "l-cut"
      ? "[2:a]atrim=0:2.2,asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo[a]"
      : "[2:a]adelay=1750|1750,aformat=channel_layouts=stereo[a]";
  run("ffmpeg", [
    "-y",
    "-i",
    first,
    "-i",
    second,
    "-i",
    tone,
    "-filter_complex",
    `[0:v][1:v]concat=n=2:v=1:a=0[v];${audioChain}`,
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-t",
    "4",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    output,
  ]);
  const probe = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-show_entries", "stream=channels", "-of", "json", output],
    { encoding: "utf8" }
  );
  if (probe.status !== 0 || !existsSync(output)) {
    throw new Error(probe.stderr || "ffprobe failed");
  }
  const parsed = JSON.parse(probe.stdout) as { format?: { duration?: string }; streams?: { channels?: number }[] };
  const durationSeconds = Number(parsed.format?.duration ?? 0);
  const channels = parsed.streams?.find((stream) => typeof stream.channels === "number")?.channels ?? 0;
  if (durationSeconds > 30) {
    throw new Error(`Unexpected long duration ${durationSeconds}`);
  }
  return { outputPath: output, durationSeconds, channels };
}
