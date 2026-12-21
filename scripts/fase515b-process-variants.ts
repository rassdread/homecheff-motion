/**
 * Local A–F processing: formant-preserving pitch, intra-sentence timing,
 * loudness match. No new speech generation.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, ".local-media/fase515");
const variantDir = resolve(srcDir, "variants");
const workDir = resolve(srcDir, "work");
const outDir = resolve(srcDir, "listen");
const SAMPLE_RATE = 44100;
const TARGET_I = -16;
const TARGET_TP = -1.5;
const TARGET_LRA = 11;

type VariantId = "A" | "B" | "C" | "D" | "E" | "F";

const VARIANTS: Array<{
  id: VariantId;
  line1: string;
  line2: string;
  pitch: number;
  intraSentence: boolean;
  line2Emotion: "reference" | "relaxed" | "surprise" | "dry";
}> = [
  { id: "A", line1: resolve(srcDir, "trial-kerstballen.mp3"), line2: resolve(srcDir, "trial-twintig.mp3"), pitch: 0, intraSentence: false, line2Emotion: "reference" },
  { id: "B", line1: resolve(srcDir, "trial-kerstballen.mp3"), line2: resolve(srcDir, "trial-twintig.mp3"), pitch: 1, intraSentence: false, line2Emotion: "reference" },
  { id: "C", line1: resolve(srcDir, "trial-kerstballen.mp3"), line2: resolve(srcDir, "trial-twintig.mp3"), pitch: 2, intraSentence: false, line2Emotion: "reference" },
  { id: "D", line1: resolve(variantDir, "D-kerstballen.mp3"), line2: resolve(variantDir, "D-twintig.mp3"), pitch: 0, intraSentence: true, line2Emotion: "relaxed" },
  { id: "E", line1: resolve(variantDir, "E-kerstballen.mp3"), line2: resolve(variantDir, "E-twintig.mp3"), pitch: 1, intraSentence: true, line2Emotion: "surprise" },
  { id: "F", line1: resolve(variantDir, "F-kerstballen.mp3"), line2: resolve(variantDir, "F-twintig.mp3"), pitch: 2, intraSentence: true, line2Emotion: "dry" },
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

function applyIntraSentence(input: string, output: string, emotion: "relaxed" | "surprise" | "dry", line: 1 | 2) {
  const window = lastWordWindow(input);
  const frames = Math.round(durationSeconds(input) * SAMPLE_RATE);
  const lastStart = Math.max(1, Math.round(window.start * SAMPLE_RATE));
  const lastEnd = Math.min(frames - 1, Math.round(window.end * SAMPLE_RATE));
  const stretch = line === 2 ? (emotion === "surprise" ? 1.16 : emotion === "dry" ? 1.2 : 1.12) : emotion === "dry" ? 1.18 : 1.14;
  const extra = Math.round((lastEnd - lastStart) * (stretch - 1));
  const targetFrames = frames + extra;
  const timemap = resolve(workDir, `${output}.timemap`);
  writeFileSync(timemap, [`0 0`, `${lastStart} ${lastStart}`, `${lastEnd} ${lastEnd + extra}`, `${frames} ${targetFrames}`].join("\n"));
  const pitchmap = resolve(workDir, `${output}.pitchmap`);
  const rise = line === 2 ? (emotion === "surprise" ? 0.7 : 0.45) : 0.25;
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

function applyPitch(input: string, output: string, semitones: number) {
  if (semitones === 0) {
    ffmpeg(["-i", input, "-c:a", "pcm_s16le", output]);
    return;
  }
  run("rubberband-r3", ["-q", "-F", "-p", String(semitones), input, output]);
}

function concatWithPause(line1: string, line2: string, output: string, pauseSeconds: number) {
  const pause = resolve(workDir, `pause-${pauseSeconds}.wav`);
  if (!existsSync(pause)) {
    ffmpeg(["-f", "lavfi", "-i", `anullsrc=r=${SAMPLE_RATE}:cl=mono`, "-t", String(pauseSeconds), "-c:a", "pcm_s16le", pause]);
  }
  const list = resolve(workDir, `${output}.concat.txt`);
  writeFileSync(list, [`file '${line1}'`, `file '${pause}'`, `file '${line2}'`].join("\n"));
  ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c:a", "pcm_s16le", output]);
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
  return stats;
}

function measureLoudness(file: string) {
  return parseLoudnormJson(ffmpegLog([
    "-i", file,
    "-af", `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`,
    "-f", "null", "-",
  ]));
}

async function main() {
  mkdirSync(workDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const report = [];

  for (const variant of VARIANTS) {
    if (!existsSync(variant.line1) || !existsSync(variant.line2)) throw new Error(`MISSING_SOURCE:${variant.id}`);
    const raw1 = resolve(workDir, `${variant.id}-1-raw.wav`);
    const raw2 = resolve(workDir, `${variant.id}-2-raw.wav`);
    toWav(variant.line1, raw1);
    toWav(variant.line2, raw2);
    const styled1 = resolve(workDir, `${variant.id}-1-style.wav`);
    const styled2 = resolve(workDir, `${variant.id}-2-style.wav`);
    if (variant.intraSentence) {
      applyIntraSentence(raw1, styled1, variant.line2Emotion === "dry" ? "dry" : variant.line2Emotion === "surprise" ? "surprise" : "relaxed", 1);
      applyIntraSentence(raw2, styled2, variant.line2Emotion === "dry" ? "dry" : variant.line2Emotion === "surprise" ? "surprise" : "relaxed", 2);
    } else {
      ffmpeg(["-i", raw1, "-c:a", "pcm_s16le", styled1]);
      ffmpeg(["-i", raw2, "-c:a", "pcm_s16le", styled2]);
    }
    const pitched1 = resolve(workDir, `${variant.id}-1-pitch.wav`);
    const pitched2 = resolve(workDir, `${variant.id}-2-pitch.wav`);
    applyPitch(styled1, pitched1, variant.pitch);
    applyPitch(styled2, pitched2, variant.pitch);
    const joined = resolve(workDir, `${variant.id}-joined.wav`);
    concatWithPause(pitched1, pitched2, joined, 0.45);
    const mp3 = resolve(outDir, `denzel-variant-${variant.id}.mp3`);
    loudnormTwoPass(joined, mp3);
    const loudness = measureLoudness(mp3);
    report.push({
      id: variant.id,
      pitchSemitones: variant.pitch,
      intraSentence: variant.intraSentence,
      duration: durationSeconds(mp3),
      integratedLufs: Number(loudness.input_i),
      truePeakDb: Number(loudness.input_tp),
      file: mp3,
    });
  }

  const comparisonParts: string[] = [];
  const legend = [];
  let cursor = 0;
  const gap = 1.15;
  for (const variant of VARIANTS) {
    const wav = resolve(workDir, `${variant.id}-norm.wav`);
    toWav(resolve(outDir, `denzel-variant-${variant.id}.mp3`), wav);
    const dur = durationSeconds(wav);
    legend.push({ id: variant.id, startSeconds: Number(cursor.toFixed(3)), endSeconds: Number((cursor + dur).toFixed(3)) });
    comparisonParts.push(wav);
    cursor += dur + gap;
  }
  const comparisonWav = resolve(workDir, "comparison.wav");
  const pause = resolve(workDir, `pause-${gap}.wav`);
  ffmpeg(["-f", "lavfi", "-i", `anullsrc=r=${SAMPLE_RATE}:cl=mono`, "-t", String(gap), "-c:a", "pcm_s16le", pause]);
  const list = resolve(workDir, "comparison.concat.txt");
  writeFileSync(list, comparisonParts.flatMap((file, index) => index === comparisonParts.length - 1 ? [`file '${file}'`] : [`file '${file}'`, `file '${pause}'`]).join("\n"));
  ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c:a", "pcm_s16le", comparisonWav]);
  const comparisonMp3 = resolve(outDir, "denzel-vergelijking-A-F.mp3");
  loudnormTwoPass(comparisonWav, comparisonMp3);
  const comparisonLoudness = measureLoudness(comparisonMp3);
  writeFileSync(resolve(outDir, "legend.json"), JSON.stringify({
    variants: report,
    comparison: {
      file: comparisonMp3,
      duration: durationSeconds(comparisonMp3),
      integratedLufs: Number(comparisonLoudness.input_i),
      legend,
    },
  }, null, 2));
  console.log(readFileSync(resolve(outDir, "legend.json"), "utf8"));
}

void main();
