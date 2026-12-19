/**
 * Idempotent import of approved HomeCheff episode masters into one Studio account.
 * Does not regenerate media, charge HC, or publish.
 */

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";

const OWNER_EMAIL = process.env.HC_IMPORT_OWNER_EMAIL?.trim() || "admin@homecheff.eu";
const DELIVER = "/Users/sergioarrias/HomeCheffProjects/homecheff-studio-brand-voice-v74/deliver";

const EPISODES = [
  {
    key: "homecheff-episode-1-alles-uit-eigen-tuin",
    title: "Alles uit eigen tuin",
    file: "alles-uit-eigen-tuin-emma-d.mp4",
    srt: "alles-uit-eigen-tuin-emma-d-nl.srt",
    durationSeconds: 36,
    width: 1080,
    height: 1620,
  },
  {
    key: "homecheff-episode-2-onder-de-lampen",
    title: "Onder de lampen",
    file: "onder-de-lampen-preview-v74.mp4",
    srt: "onder-de-lampen-nl-v74.srt",
    durationSeconds: 46,
    width: 1080,
    height: 1920,
  },
] as const;

async function main() {
  const owner = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } });
  if (!owner) throw new Error(`OWNER_NOT_FOUND:${OWNER_EMAIL}`);
  const results = [];
  for (const episode of EPISODES) {
    const existing = await prisma.animationProject.findFirst({
      where: { ownerId: owner.id, bundleKey: episode.key },
      include: { renderVersions: true },
    });
    const bytes = await readFile(path.join(DELIVER, episode.file));
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const posterDir = await mkdtemp(path.join(tmpdir(), "hc-episode-poster-"));
    const posterFile = path.join(posterDir, "cover.jpg");
    const posterRun = spawnSync("ffmpeg", ["-y", "-ss", "1", "-i", path.join(DELIVER, episode.file), "-frames:v", "1", "-q:v", "3", posterFile], { encoding: "utf8" });
    if (posterRun.status !== 0) throw new Error(`POSTER_FAILED:${episode.key}`);
    const posterBytes = await readFile(posterFile);
    const poster = await uploadPublicBlob({
      pathname: `studio/${owner.id}/episodes/${episode.key}/${checksum.slice(0, 16)}.jpg`,
      body: posterBytes,
      contentType: "image/jpeg",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "episode-import-poster", provider: "vercel_blob" },
    });
    if (existing?.renderVersions.some((row) => row.status === "completed" && row.finalVideoUrl)) {
      const handoff = (existing.studioHandoffJson && typeof existing.studioHandoffJson === "object" ? existing.studioHandoffJson : {}) as Record<string, unknown>;
      await prisma.animationProject.update({
        where: { id: existing.id },
        data: { studioHandoffJson: { ...handoff, importedPosterUrl: poster.url } },
      });
      results.push({ title: episode.title, projectId: existing.id, reused: true, poster: true });
      continue;
    }
    const uploaded = await uploadPublicBlob({
      pathname: `studio/${owner.id}/episodes/${episode.key}/${checksum.slice(0, 16)}.mp4`,
      body: bytes,
      contentType: "video/mp4",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "episode-import", provider: "vercel_blob" },
    });
    const srt = await readFile(path.join(DELIVER, episode.srt), "utf8");
    const project = existing ?? await prisma.animationProject.create({
      data: {
        ownerId: owner.id,
        title: episode.title,
        status: "completed",
        projectType: "instant_premium",
        userPrompt: "creative-preset:homecheff-episode-import",
        bundleName: "HomeCheff comedy",
        bundleKey: episode.key,
        instantOutputDurationSeconds: episode.durationSeconds,
        aspectRatio: episode.height > episode.width ? "9:16" : "2:3",
        studioHandoffJson: {
          importedMasterUrl: uploaded.url,
          importedPosterUrl: poster.url,
          importChecksum: checksum,
          sourceFile: episode.file,
          private: true,
          hcCharged: 0,
          regenerated: false,
          creativeProduction: {
            customerLayers: {
              subtitle: srt,
              separateAudio: false,
              bakedText: true,
            },
          },
        },
      },
    });
    if (existing) {
      await prisma.animationProject.update({
        where: { id: project.id },
        data: {
          status: "completed",
          studioHandoffJson: {
            importedMasterUrl: uploaded.url,
            importedPosterUrl: poster.url,
            importChecksum: checksum,
            sourceFile: episode.file,
            private: true,
            hcCharged: 0,
            regenerated: false,
          },
        },
      });
    }
    const version = await prisma.projectRenderVersion.create({
      data: {
        projectId: project.id,
        renderVersionNumber: 1,
        kind: "initial",
        status: "completed",
        sourceImageSetId: project.id,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1`,
        cleanVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1&clean=1`,
        promptSnapshot: { imported: true, checksum },
        storyboardSnapshot: { title: episode.title },
        settingsSnapshot: { importedMasterUrl: uploaded.url, width: episode.width, height: episode.height },
        versionNote: "Goedgekeurde master",
        completedAt: new Date(),
      },
    });
    results.push({ title: episode.title, projectId: project.id, versionId: version.id, reused: false, bytes: bytes.length });
  }
  console.log(JSON.stringify({ ownerEmail: OWNER_EMAIL, ownerId: owner.id, results }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
