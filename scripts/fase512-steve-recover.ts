/**
 * Additive Steve recovery.
 * Keeps original admin productions. Creates Steve-owned imported masters only.
 * Does not change passwords, wallets, or other customers.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";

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
const STEVE_EMAIL = "steve@homecheff.eu";
const STEVE_CENTRAL = "c54bbbcf-1323-4539-8e30-c2a6b7f95662";
const ADMIN_ID = "cmsnergcy0000ih04f3fl6ljp";

const EPISODES = [
  {
    sourceId: "cmxuxfaxb0001dhqqz66jiq5v",
    bundleKey: "steve-import-episode-1-alles-uit-eigen-tuin",
    title: "Alles uit eigen tuin",
    durationSeconds: 36,
    width: 1080,
    height: 1620,
  },
  {
    sourceId: "cmxuxflfu0005dhqq9e16he5i",
    bundleKey: "steve-import-episode-2-onder-de-lampen",
    title: "Onder de lampen",
    durationSeconds: 46,
    width: 1080,
    height: 1920,
  },
  {
    sourceId: "cmxuxj6n50001dhoi31whf53v",
    bundleKey: "steve-import-episode-3-o-dennenboom",
    title: "O Dennenboom",
    durationSeconds: 40,
    width: 1080,
    height: 1920,
  },
] as const;

async function main() {
  loadEnvFile(".env");
  const steve = await prisma.user.findUnique({
    where: { id: STEVE_ID },
    select: { id: true, email: true, centralUserId: true, role: true, studioWallet: true },
  });
  if (!steve || steve.email !== STEVE_EMAIL || steve.centralUserId !== STEVE_CENTRAL || steve.role !== "user") {
    throw new Error("STEVE_ACCOUNT_NOT_VERIFIED");
  }
  const walletBefore = steve.studioWallet;
  const adminProjects = await prisma.animationProject.findMany({
    where: { ownerId: ADMIN_ID, id: { in: EPISODES.map((item) => item.sourceId) } },
    select: { id: true, ownerId: true, title: true, status: true, studioHandoffJson: true, bundleKey: true },
  });
  const steveBefore = await prisma.animationProject.findMany({
    where: { ownerId: STEVE_ID },
    select: { id: true, title: true, status: true, bundleKey: true },
  });
  const backup = {
    at: new Date().toISOString(),
    steve: { id: steve.id, email: steve.email, centralUserId: steve.centralUserId, wallet: walletBefore, projects: steveBefore },
    adminEpisodes: adminProjects,
  };
  const outDir = path.join(process.cwd(), ".local-media", "fase512");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "steve-backup-manifest.json"), JSON.stringify(backup, null, 2));

  const results = [];
  for (const episode of EPISODES) {
    const source = adminProjects.find((row) => row.id === episode.sourceId);
    if (!source || source.ownerId !== ADMIN_ID) throw new Error(`SOURCE_MISSING:${episode.sourceId}`);
    const handoff = (source.studioHandoffJson && typeof source.studioHandoffJson === "object" ? source.studioHandoffJson : {}) as Record<string, unknown>;
    const live = handoff.liveProduction && typeof handoff.liveProduction === "object" ? handoff.liveProduction as Record<string, unknown> : null;
    const master = typeof handoff.importedMasterUrl === "string" && handoff.importedMasterUrl.startsWith("https://")
      ? (episode.sourceId === "cmxuxj6n50001dhoi31whf53v"
        ? "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v11-full.mp4"
        : handoff.importedMasterUrl)
      : typeof live?.fullUrl === "string" ? live.fullUrl : null;
    const poster = typeof handoff.importedPosterUrl === "string" ? handoff.importedPosterUrl : null;
    if (!master) throw new Error(`MASTER_MISSING:${episode.sourceId}`);
    const existing = await prisma.animationProject.findFirst({
      where: { ownerId: STEVE_ID, bundleKey: episode.bundleKey },
      include: { renderVersions: true },
    });
    if (existing) {
      results.push({ title: episode.title, projectId: existing.id, reused: true, master });
      continue;
    }
    const project = await prisma.animationProject.create({
      data: {
        ownerId: STEVE_ID,
        title: episode.title,
        status: "completed",
        projectType: "instant_premium",
        userPrompt: "creative-preset:homecheff-episode-import",
        bundleName: "HomeCheff comedy",
        bundleKey: episode.bundleKey,
        sourceProjectId: source.id,
        instantOutputDurationSeconds: episode.durationSeconds,
        aspectRatio: episode.height > episode.width ? "9:16" : "2:3",
        studioHandoffJson: {
          importedMasterUrl: master,
          importedPosterUrl: poster,
          importedFromProjectId: source.id,
          importedFromOwnerId: ADMIN_ID,
          importedKind: "imported_master",
          editableStudioProject: false,
          private: true,
          hcCharged: 0,
          regenerated: false,
          sourceTitle: source.title,
        },
      },
    });
    await prisma.projectRenderVersion.create({
      data: {
        projectId: project.id,
        renderVersionNumber: 1,
        kind: "initial",
        status: "completed",
        sourceImageSetId: project.id,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1`,
        cleanVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1&clean=1`,
        promptSnapshot: { imported: true, importedKind: "imported_master" },
        storyboardSnapshot: { title: episode.title, importedMaster: true },
        settingsSnapshot: { importedMasterUrl: master, width: episode.width, height: episode.height },
        versionNote: "Geïmporteerde master",
        completedAt: new Date(),
      },
    });
    results.push({ title: episode.title, projectId: project.id, reused: false, master });
  }

  const libraryAdds = [
    {
      family: "music",
      sourceKind: "fase512_music",
      sourceId: "christmas-a",
      title: "Jamaicaanse kerstreggae",
      url: "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-music-a.mp3",
    },
    {
      family: "music",
      sourceKind: "fase512_music",
      sourceId: "christmas-b",
      title: "Caribische kerstmuziek",
      url: "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-music-b.mp3",
    },
    {
      family: "music",
      sourceKind: "fase512_music",
      sourceId: "christmas-c",
      title: "Grappige kerstreggae",
      url: "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-music-c.mp3",
    },
  ];
  let libraryLinked = 0;
  for (const item of libraryAdds) {
    const existing = await prisma.studioLibraryAsset.findUnique({
      where: { ownerId_sourceKind_sourceId: { ownerId: STEVE_ID, sourceKind: item.sourceKind, sourceId: item.sourceId } },
    });
    if (existing) continue;
    await prisma.studioLibraryAsset.create({
      data: {
        ownerId: STEVE_ID,
        family: item.family,
        category: "music",
        title: item.title,
        origin: "imported",
        previewUrl: item.url,
        downloadUrl: item.url,
        backingStore: "external_url",
        sourceKind: item.sourceKind,
        sourceId: item.sourceId,
        mimeType: "audio/mpeg",
      },
    });
    libraryLinked += 1;
  }

  const steveAfter = await prisma.user.findUnique({
    where: { id: STEVE_ID },
    select: {
      studioWallet: true,
      animationProjects: { select: { id: true, title: true, bundleKey: true, status: true } },
      studioCharacters: { select: { name: true } },
      studioLibraryAssets: { select: { family: true, title: true } },
    },
  });
  const walletAfter = steveAfter?.studioWallet;
  const walletUnchanged = JSON.stringify(walletBefore) === JSON.stringify(walletAfter);
  const adminAfter = await prisma.animationProject.findMany({
    where: { ownerId: ADMIN_ID, id: { in: EPISODES.map((item) => item.sourceId) } },
    select: { id: true, ownerId: true, title: true },
  });
  const report = {
    steveVerified: true,
    results,
    libraryLinked,
    steveProjectsAfter: steveAfter?.animationProjects ?? [],
    characters: steveAfter?.studioCharacters ?? [],
    library: steveAfter?.studioLibraryAssets ?? [],
    walletUnchanged,
    adminOriginalsPreserved: adminAfter.length === 3 && adminAfter.every((row) => row.ownerId === ADMIN_ID),
  };
  writeFileSync(path.join(outDir, "steve-recover-result.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await prisma.$disconnect();
}

void main();
