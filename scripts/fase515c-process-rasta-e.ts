/**
 * Local E processing for episode lines: intra-sentence timing, +1 formant pitch, loudness.
 * Episode 3 reuses the approved E source fragments.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, ".local-media/fase515");
const episodeDir = resolve(srcDir, "episode-e");
const variantDir = resolve(srcDir, "variants");
const workDir = resolve(srcDir, "work-e");
const outDir = resolve(srcDir, "listen-e");
const SAMPLE_RATE = 44100;
const TARGET_I = -16;
const TARGET_TP = -1.5;
const TARGET_LRA = 11;

type Emotion = "relaxed" | "surprise" | "dry" | "enthusiasm";

const LINES: Array<{ id: string; source: string; emotion: Emotion; line: 1 | 2 }> = [
  { id: "ep3-kerstballen", source: resolve(variantDir, "E-kerstballen.mp3"), emotion: "relaxed", line: 1 },
  { id: "ep3-twintig", source: resolve(variantDir, "E-twintig.mp3"), emotion: "surprise", line: 2 },
  { id: "ep1-opening", source: resolve(episodeDir, "ep1-opening.mp3"), emotion: "enthusiasm", line: 1 },
  { id: "ep1-grown", source: resolve(episodeDir, "ep1-grown.mp3"), emotion: "dry", line: 1 },
  { id: "ep1-tomatoes", source: resolve(episodeDir, "ep1-tomatoes.mp3"), emotion: "relaxed", line: 2 },
  { id: "ep1-broer", source: resolve(episodeDir, "ep1-broer.mp3"), emotion: "surprise", line: 2 },
  { id: "ep2-count", source: resolve(episodeDir, "ep2-count.mp3"), emotion: "surprise", line: 2 },
  { id: "ep2-twenty", source: resolve(episodeDir, "ep2-twenty.mp3"), emotion: "surprise", line: 2 },
  { id: "ep2-same", source: resolve(episodeDir, "ep2-same.mp3"), emotion: "dry", line: 2 },
  { id: "ep2-bow", source: resolve(episodeDir, "ep2-bow.mp3"), emotion: "surprise", line: 2 },
];

function run(bin: string, args: string[]) {
  return execFileSync(bin, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function ffmpegLog(args: string[]): string {
  const result = spawnSync("ffmpeg", ["-hide_banner", ...args], { encoding: "utf8" });
  return `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
}

function parseLoudnormJson(log: string) {
  const start = log.lastIndexOf("{");
  const end = log.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error(`LOUDNORM_JSON_MISSING:${log.slice(-240)}`);
  return JSON.parse(log.slice(start, end + 1)) as {
    input_i: string; input_tp: string; input_lra: string; input_thresh: string; target_offset: string;
  };
}

function ffmpeg(args: string[]) {
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: ["ignore", "pipe", "pipe"] });
}

function durationSeconds(file: string): number {
  const out = run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
  return Number(out.trim());
}

function toWav(input: string, output: string) {
  ffmpeg(["-i", input, "-ac", "1", "-ar", String(SAMPLE_RATE), "-c:a", "pcm_s16le", output]);
}

function silenceRegions(file: string): Array<{ start: number; end: number }> {
  const stderr = ffmpegLog(["-i", file, "-af", "silencedetect=noise=-35dB:d=0.10", "-f", "null", "-"]);
  const starts = [...stderr.matchAll(/silence_start:\s*([0-9.]+)/g)].map((match) => Number(match[1]));
  const ends = [...stderr.matchAll(/silence_end:\s*([0-9.]+)/g)].map((match) => Number(match[1]));
  return starts.map((start, index) => ({ start, end: ends[index] ?? durationSeconds(file) }));
}

function lastWordWindow(file: string): { start: number; end: number; duration: number } {
  const duration = durationSeconds(file);
  const silences = silenceRegions(file);
  const speechEnd = [...silences].reverse().find((region) => region.end >= duration - 0.05)?.start ?? duration;
  const internal = silences.filter((region) => region.start > 0.2 && region.end < speechEnd - 0.08);
  const lastPause = internal.at(-1);
  const start = lastPause ? lastPause.end : Math.max(0.12, speechEnd * 0.62);
  return { start, end: speechEnd, duration };
}

function applyIntraSentence(input: string, output: string, emotion: Emotion, line: 1 | 2) {
  const window = lastWordWindow(input);
  const frames = Math.round(durationSeconds(input) * SAMPLE_RATE);
  const lastStart = Math.max(1, Math.round(window.start * SAMPLE_RATE));
  const lastEnd = Math.min(frames - 1, Math.round(window.end * SAMPLE_RATE));
  const mapped = emotion === "dry" ? "dry" : emotion === "surprise" ? "surprise" : "relaxed";
  const stretch = line === 2 ? (mapped === "surprise" ? 1.16 : mapped === "dry" ? 1.2 : 1.12) : mapped === "dry" ? 1.18 : 1.14;
  const extra = Math.round((lastEnd - lastStart) * (stretch - 1));
  const targetFrames = frames + extra;
  const timemap = resolve(workDir, `${output}.timemap`);
  writeFileSync(timemap, [`0 0`, `${lastStart} ${lastStart}`, `${lastEnd} ${lastEnd + extra}`, `${frames} ${targetFrames}`].join("\n"));
  const pitchmap = resolve(workDir, `${output}.pitchmap`);
  const rise = line === 2 ? (mapped === "surprise" ? 0.7 : 0.45) : 0.25;
  const fall = line === 1 ? -0.2 : 0.15;
  writeFileSync(pitchmap, [
    `0 0`,
    `${Math.round(frames * 0.28)} ${fall}`,
    `${lastStart} ${rise}`,
    `${lastEnd} ${line === 2 ? rise + 0.25 : 0.05}`,
    `${frames} 0`,
  ].join("\n"));
  const stretched = `${output}.stretch.wav`;
  run("rubberband-r3", ["-q", "-F", "-M", timemap, "-t", String(targetFrames / frames), input, stretched]);
  run("rubberband-r3", ["-q", "-F", "--pitchmap", pitchmap, stretched, output]);
}

function loudnormTwoPass(input: string, outputMp3: string) {
  const stats = parseLoudnormJson(ffmpegLog([
    "-i", input,
    "-af", `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`,
    "-f", "null", "-",
  ]));
  ffmpeg([
    "-i", input,
    "-af", `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:offset=${stats.target_offset}:linear=true`,
    "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k",
    outputMp3,
  ]);
}

function measure(file: string) {
  const loud = parseLoudnormJson(ffmpegLog([
    "-i", file,
    "-af", `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`,
    "-f", "null", "-",
  ]));
  const peakLog = ffmpegLog(["-i", file, "-af", "volumedetect", "-f", "null", "-"]);
  const peak = Number((peakLog.match(/max_volume:\s*([-0-9.]+)/) ?? [])[1] ?? "nan");
  const mean = Number((peakLog.match(/mean_volume:\s*([-0-9.]+)/) ?? [])[1] ?? "nan");
  return {
    duration: durationSeconds(file),
    integratedLufs: Number(loud.input_i),
    truePeakDb: Number(loud.input_tp),
    maxDb: peak,
    meanDb: mean,
    clipped: peak > -0.3,
  };
}

async function main() {
  mkdirSync(workDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const report = [];
  for (const line of LINES) {
    if (!existsSync(line.source)) throw new Error(`MISSING_SOURCE:${line.id}`);
    const raw = resolve(workDir, `${line.id}-raw.wav`);
    const styled = resolve(workDir, `${line.id}-style.wav`);
    const pitched = resolve(workDir, `${line.id}-pitch.wav`);
    const mp3 = resolve(outDir, `${line.id}.mp3`);
    toWav(line.source, raw);
    applyIntraSentence(raw, styled, line.emotion, line.line);
    run("rubberband-r3", ["-q", "-F", "-p", "1", styled, pitched]);
    loudnormTwoPass(pitched, mp3);
    const stats = measure(mp3);
    report.push({ id: line.id, source: line.source, file: mp3, emotion: line.emotion, ...stats });
  }
  copyFileSync(resolve(srcDir, "listen/denzel-variant-E.mp3"), resolve(outDir, "denzel-variant-E-approved.mp3"));
  writeFileSync(resolve(outDir, "qc.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main();
