/**
 * Read-only legacy media dry-run. Prints counts only. Never prints URLs or tokens.
 * Does not copy, rewrite, or delete blobs.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function collect(value: unknown, into: Set<string>) {
  if (typeof value === "string" && value.includes("blob.vercel-storage.com")) into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collect(item, into));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collect(item, into));
}

function hostKind(url: string): "public" | "private" | "other" {
  if (url.includes(".private.blob.vercel-storage.com")) return "private";
  if (url.includes(".public.blob.vercel-storage.com") || url.includes(".blob.vercel-storage.com")) return "public";
  return "other";
}

async function main() {
  const projects = await prisma.animationProject.findMany({
    select: {
      id: true,
      ownerId: true,
      studioHandoffJson: true,
      instantPreviousFinalVideoUrl: true,
      instantCleanFinalVideoUrl: true,
      images: { select: { previewUrl: true } },
      transitions: { select: { outputVideoUrl: true } },
      exports: { select: { outputVideoUrl: true } },
      languageExports: { select: { outputVideoUrl: true, sourceFinalVideoUrl: true, sourceCleanVideoUrl: true } },
      renderVersions: { select: { finalVideoUrl: true, cleanVideoUrl: true, settingsSnapshot: true } },
    },
  });

  const byOwner = new Map<string, { projects: number; publicRefs: number; privateRefs: number }>();
  let publicRefs = 0;
  let privateRefs = 0;
  let duplicateRefs = 0;
  const seen = new Map<string, number>();

  for (const project of projects) {
    const urls = new Set<string>();
    collect(project.studioHandoffJson, urls);
    collect(project.instantPreviousFinalVideoUrl, urls);
    collect(project.instantCleanFinalVideoUrl, urls);
    for (const row of project.images) collect(row.previewUrl, urls);
    for (const row of project.transitions) collect(row.outputVideoUrl, urls);
    for (const row of project.exports) collect(row.outputVideoUrl, urls);
    for (const row of project.languageExports) {
      collect(row.outputVideoUrl, urls);
      collect(row.sourceFinalVideoUrl, urls);
      collect(row.sourceCleanVideoUrl, urls);
    }
    for (const row of project.renderVersions) {
      collect(row.finalVideoUrl, urls);
      collect(row.cleanVideoUrl, urls);
      collect(row.settingsSnapshot, urls);
    }
    const owner = byOwner.get(project.ownerId) ?? { projects: 0, publicRefs: 0, privateRefs: 0 };
    if (urls.size) owner.projects += 1;
    for (const url of urls) {
      seen.set(url, (seen.get(url) ?? 0) + 1);
      if (hostKind(url) === "private") {
        privateRefs += 1;
        owner.privateRefs += 1;
      } else {
        publicRefs += 1;
        owner.publicRefs += 1;
      }
    }
    byOwner.set(project.ownerId, owner);
  }
  for (const count of seen.values()) if (count > 1) duplicateRefs += 1;

  const library = await prisma.studioLibraryAsset.findMany({
    select: { ownerId: true, previewUrl: true, downloadUrl: true, backingStore: true },
  });
  let libraryPublic = 0;
  for (const row of library) {
    if (row.previewUrl?.includes("blob.vercel-storage.com") || row.downloadUrl?.includes("blob.vercel-storage.com")) {
      libraryPublic += 1;
    }
  }

  console.log(JSON.stringify({
    mode: "dry-run",
    mutated: false,
    projects: projects.length,
    owners: byOwner.size,
    publicBlobRefs: publicRefs,
    privateBlobRefs: privateRefs,
    duplicateBlobRefs: duplicateRefs,
    libraryAssets: library.length,
    libraryBlobAssets: libraryPublic,
    ownersWithPublicMedia: [...byOwner.values()].filter((row) => row.publicRefs > 0).length,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "dry-run failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
