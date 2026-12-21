/**
 * Local A/B for Sergio punchline. No new voice unless local edit fails.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

import path from "node:path";
import { spawnSync } from "node:child_process";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const ROOT = path.join(process.cwd(), ".local-media", "fase510b", PROJECT_ID);

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || `${command}_failed`);
  return result.stdout;
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  mkdirSync(ROOT, { recursive: true });
  const sourceUrl = process.argv[2];
  if (!sourceUrl) throw new Error("SERGIO_SPEECH_URL_REQUIRED");
  const original = path.join(ROOT, "sergio-punchline-a.mp3");
  if (!existsSync(original)) {
    const response = await fetch(sourceUrl);
    if (!response.ok) throw new Error(`DOWNLOAD_${response.status}`);
    writeFileSync(original, Buffer.from(await response.arrayBuffer()));
  }
  const duration = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", original]).trim());
  const silence = spawnSync("ffmpeg", ["-i", original, "-af", "silencedetect=noise=-32dB:d=0.08", "-f", "null", "-"], { encoding: "utf8" });
  const ends = [...silence.stderr.matchAll(/silence_end: ([0-9.]+)/g)].map((match) => Number(match[1]));
  const splitAt = ends.find((value) => value > 0.35 && value < duration - 0.25) ?? Math.min(duration * 0.42, 0.9);
  const improved = path.join(ROOT, "sergio-punchline-b.mp3");
  run("ffmpeg", [
    "-y", "-i", original,
    "-filter_complex",
    `[0:a]atrim=0:${splitAt.toFixed(3)},asetpts=PTS-STARTPTS,asplit=1[a];[0:a]atrim=${splitAt.toFixed(3)},asetpts=PTS-STARTPTS,atempo=0.94,volume=0.92[b];aevalsrc=0:d=0.30[gap];[a][gap][b]concat=n=3:v=0:a=1[out]`,
    "-map", "[out]", improved,
  ]);
  const uploadedA = await uploadPublicBlob({
    pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/v11-sergio-punchline-a.mp3`,
    body: readFileSync(original),
    contentType: "audio/mpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
  });
  const uploadedB = await uploadPublicBlob({
    pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/v11-sergio-punchline-b.mp3`,
    body: readFileSync(improved),
    contentType: "audio/mpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
  });
  const improvedDuration = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", improved]).trim());
  writeFileSync(path.join(ROOT, "sergio-punchline-ab.json"), JSON.stringify({
    a: uploadedA.url,
    b: uploadedB.url,
    originalSeconds: duration,
    improvedSeconds: improvedDuration,
    splitAt,
    subtitle: "Ik ken m’n mensen.",
  }, null, 2));
  console.log(JSON.stringify({ a: uploadedA.url, b: uploadedB.url, splitAt, originalSeconds: duration, improvedSeconds: improvedDuration }, null, 2));
}

void main();
