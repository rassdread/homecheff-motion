/**
 * Upload named local Steve library files to durable blob storage
 * and link them to the verified production Steve account.
 * Does not upload unnamed personal reference hashes.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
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

const STEVE_ID = "cmszybweq0000jl046b7qqvt5";
const ITEMS = [
  { sourceId: "cheff-ref", family: "character", title: "CHEFF", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/609586460c8f9d2377373a3cd5d62392ea6e7de52b819588639a77bd959c0f58.jpg", mime: "image/jpeg" },
  { sourceId: "rasta-ref", family: "character", title: "Rasta", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/e654705104d3abaf76f3da3f26294070c5b33c0b6346f1a99df5ad2972e6902c.png", mime: "image/png" },
  { sourceId: "sergio-ref", family: "character", title: "Sergio", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/3ef25f414de0580a6230282f4bc8f5181a307d6000e828c00568b89fd12b61d7.png", mime: "image/png" },
  { sourceId: "rasta-kleding", family: "image", title: "Rasta kleding", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/0e2c674f206d54fbd0b0446db88b4163d58aadaf38d1a73e4c0e00342f28958c.png", mime: "image/png" },
  { sourceId: "tuin", family: "location", title: "Tuin", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/18fd34e1614ddceb792aaf66e896ba4327958566685a03703ea9fbb40e956953.png", mime: "image/png" },
  { sourceId: "logo", family: "brand", title: "HomeCheff-logo", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/eb0fc5142eb5f41de39af39779245f4055f13ab53d38b093b8629b99e3962842.png", mime: "image/png" },
  { sourceId: "voice-sergio", family: "voice", title: "Sergio Nederlands", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/db6e688bfbb5d7826ba84e3b3c2fe7e66ad72922e08f401892f36d6e78f06c4e.mp3", mime: "audio/mpeg" },
  { sourceId: "voice-cheff", family: "voice", title: "CHEFF opgenomen regel", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/ef1c5b4645ab306feb186b382150d29709c0e402ac12001bcefbe3635dc4b461.mp3", mime: "audio/mpeg" },
  { sourceId: "voice-rasta", family: "voice", title: "Rasta opgenomen regel", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/b3d61da34822dbeaecd4523365c65ae28b4b471deb1dc42c38415fc29d9f84b3.mp3", mime: "audio/mpeg" },
  { sourceId: "music-reggae", family: "music", title: "Reggae", file: ".local-media/cmxs0o6w50000dh5miesiz8h9/e8d21af4ebd30fb358cf0036ee153c984253532b93c447aa4d437fa6f023d2f6.mp3", mime: "audio/mpeg" },
  { sourceId: "sfx-door", family: "sfx", title: "Deur", file: "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sfx-lamp-door.mp3", mime: "audio/mpeg" },
  { sourceId: "sfx-v11", family: "sfx", title: "O Dennenboom geluidseffecten", file: ".local-media/fase512/v11/v11-sfx-stem.m4a", mime: "audio/mp4" },
] as const;

async function main() {
  loadEnvFile(".env");
  const steve = await prisma.user.findUnique({ where: { id: STEVE_ID }, select: { email: true, centralUserId: true } });
  if (steve?.email !== "steve@homecheff.eu" || steve.centralUserId !== "c54bbbcf-1323-4539-8e30-c2a6b7f95662") {
    throw new Error("STEVE_ACCOUNT_NOT_VERIFIED");
  }
  const results = [];
  for (const item of ITEMS) {
    if (!existsSync(item.file)) {
      results.push({ title: item.title, status: "missing", file: item.file });
      continue;
    }
    const existing = await prisma.studioLibraryAsset.findUnique({
      where: { ownerId_sourceKind_sourceId: { ownerId: STEVE_ID, sourceKind: "fase512_library", sourceId: item.sourceId } },
    });
    if (existing?.previewUrl?.startsWith("https://")) {
      results.push({ title: item.title, status: "reused", url: existing.previewUrl });
      continue;
    }
    const uploaded = await uploadPublicBlob({
      pathname: `studio/${STEVE_ID}/library/${item.sourceId}${path.extname(item.file)}`,
      body: readFileSync(item.file),
      contentType: item.mime,
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "fase512-steve-library", provider: "vercel_blob" },
    });
    if (existing) {
      await prisma.studioLibraryAsset.update({
        where: { id: existing.id },
        data: { previewUrl: uploaded.url, downloadUrl: uploaded.url, storageKey: uploaded.pathname },
      });
    } else {
      await prisma.studioLibraryAsset.create({
        data: {
          ownerId: STEVE_ID,
          family: item.family,
          category: item.family,
          title: item.title,
          origin: "imported",
          previewUrl: uploaded.url,
          downloadUrl: uploaded.url,
          storageKey: uploaded.pathname,
          backingStore: "external_url",
          sourceKind: "fase512_library",
          sourceId: item.sourceId,
          mimeType: item.mime,
        },
      });
    }
    results.push({ title: item.title, status: "linked", url: uploaded.url });
  }
  const outDir = path.join(process.cwd(), ".local-media", "fase512");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "steve-library-result.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  await prisma.$disconnect();
}

void main();
