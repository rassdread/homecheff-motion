/**
 * Upload processed Denzel A–F listen files. Does not generate speech.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv(file: string) {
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

const root = resolve(import.meta.dirname, "..");
loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, ".env.local"));

import { uploadPublicBlob } from "../src/lib/vercel-blob-config";

const dir = resolve(root, ".local-media/fase515/listen");
const files = [
  "denzel-variant-A.mp3",
  "denzel-variant-B.mp3",
  "denzel-variant-C.mp3",
  "denzel-variant-D.mp3",
  "denzel-variant-E.mp3",
  "denzel-variant-F.mp3",
  "denzel-vergelijking-A-F.mp3",
] as const;

async function main() {
  const uploaded = [];
  for (const name of files) {
    const local = resolve(dir, name);
    if (!existsSync(local)) throw new Error(`MISSING:${name}`);
    const result = await uploadPublicBlob({
      pathname: `studio/cmszybweq0000jl046b7qqvt5/fase515/${name}`,
      body: readFileSync(local),
      contentType: "audio/mpeg",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "fase515b-denzel-variants", provider: "vercel_blob" },
    });
    uploaded.push({ id: name, url: result.url, bytes: readFileSync(local).length });
  }
  writeFileSync(resolve(dir, "listen-urls.json"), JSON.stringify(uploaded, null, 2));
  console.log(JSON.stringify(uploaded, null, 2));
}

void main();
