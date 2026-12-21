/**
 * Unpaid comparison mixes for O DENNENBOOM v11.
 * Same picture, dialogue, commercial, SFX and branding. Only background music changes.
 * Does not create version 12.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function run(bin: string, args: string[]) {
  const result = spawnSync(bin, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${bin} failed: ${(result.stderr || result.stdout || "").slice(-1200)}`);
  }
  return `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
}

const ROOT = process.cwd();
const DIR = path.join(ROOT, ".local-media", "fase512");
const V11 = path.join(DIR, "v11");
const DURATION = 40.041;
const OWNER = "cmsnergcy0000ih04f3fl6ljp";
const PROJECT = "cmxuxj6n50001dhoi31whf53v";

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  mkdirSync(DIR, { recursive: true });
  const ambience = path.join(DIR, "ambience.wav");
  run("ffmpeg", [
    "-y",
    "-f", "lavfi", "-i", `anoisesrc=color=pink:amplitude=0.018:sample_rate=44100:duration=${DURATION}`,
    "-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.02:sample_rate=44100:duration=${DURATION}`,
    "-filter_complex", "[0:a]lowpass=f=700,volume=0.55,afade=t=out:st=19.6:d=0.4[in];[1:a]lowpass=f=1100,volume=0.45,afade=t=in:st=19.8:d=0.5[outb];[in][outb]amix=inputs=2:duration=first:normalize=0[a]",
    "-map", "[a]", ambience,
  ]);

  const speechBed = path.join(DIR, "speech-sfx-bed.wav");
  run("ffmpeg", [
    "-y",
    "-i", path.join(V11, "v11-dialogue-stem.m4a"),
    "-i", path.join(V11, "v11-sfx-stem.m4a"),
    "-i", path.join(V11, "v11-commercial-stem.m4a"),
    "-i", ambience,
    "-filter_complex",
    [
      `[0:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${DURATION}[dlg]`,
      `[1:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${DURATION}[sfx]`,
      `[2:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=2[cfull][cfull2]`,
      `[cfull]atrim=start=0:end=9.28,asetpts=PTS-STARTPTS,adelay=24080|24080[emma]`,
      `[cfull2]atrim=start=9.28,asetpts=PTS-STARTPTS,adelay=35080|35080[studio]`,
      `[3:a]volume=0.22[amb]`,
      `[dlg][sfx][emma][studio][amb]amix=inputs=5:duration=first:dropout_transition=0:normalize=0[bed]`,
    ].join(";"),
    "-map", "[bed]",
    speechBed,
  ]);

  const links: Record<string, string> = {};
  for (const id of ["a", "b", "c"] as const) {
    const musicIn = path.join(DIR, `music-${id}.mp3`);
    const musicTrim = path.join(DIR, `music-${id}-trim.wav`);
    const preview = path.join(DIR, `preview-${id}.mp4`);
    const mixWav = path.join(DIR, `preview-${id}.wav`);
    run("ffmpeg", [
      "-y", "-i", musicIn,
      "-af", `aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=duration=${DURATION},afade=t=in:st=0:d=0.12,afade=t=out:st=${(DURATION - 1.35).toFixed(2)}:d=1.35,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100`,
      "-ar", "44100",
      musicTrim,
    ]);
    run("ffmpeg", [
      "-y",
      "-i", speechBed,
      "-i", musicTrim,
      "-filter_complex",
      "[0:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=2[bed][sc];[1:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.42[mraw];[mraw][sc]sidechaincompress=threshold=0.05:ratio=6:attack=25:release=380:makeup=1[ducked];[bed][ducked]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-15:TP=-1.2:LRA=11,aresample=44100[a]",
      "-map", "[a]",
      "-ar", "44100",
      mixWav,
    ]);
    run("ffmpeg", [
      "-y",
      "-i", path.join(V11, "v11-full.mp4"),
      "-i", mixWav,
      "-map", "0:v", "-map", "1:a",
      "-c:v", "copy", "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
      "-t", String(DURATION),
      "-movflags", "+faststart",
      preview,
    ]);
    const musicUpload = await uploadPublicBlob({
      pathname: `studio/${OWNER}/live/${PROJECT}/fase512-music-${id}.mp3`,
      body: readFileSync(musicIn),
      contentType: "audio/mpeg",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "fase512-music-preview", provider: "vercel_blob" },
    });
    const previewUpload = await uploadPublicBlob({
      pathname: `studio/${OWNER}/live/${PROJECT}/fase512-preview-${id}.mp4`,
      body: readFileSync(preview),
      contentType: "video/mp4",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "fase512-music-preview", provider: "vercel_blob" },
    });
    links[`MUSIC_${id.toUpperCase()}_URL`] = musicUpload.url;
    links[`FULL_PREVIEW_${id.toUpperCase()}_URL`] = previewUpload.url;
  }

  writeFileSync(path.join(DIR, "preview-links.json"), JSON.stringify(links, null, 2));
  console.log(JSON.stringify({ status: "MIXED", links }, null, 2));
}

void main();
