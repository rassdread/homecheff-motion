/**
 * Read-only historical media inventory. Prints counts and sizes only. Never prints URLs or tokens.
 * Does not copy, rewrite, or delete blobs.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PROTECTED_PROJECT_IDS = new Set([
  "cmxuxfaxb0001dhqqz66jiq5v",
  "cmxuxflfu0005dhqq9e16he5i",
  "cmxuxj6n50001dhoi31whf53v",
  "cmxwnd2j000012jkshvl8ddgi",
  "cmxwnd2m000052jks28mqu4tr",
  "cmxwnd2ns00092jksgbjmam5l",
]);

function collect(value: unknown, into: Set<string>) {
  if (typeof value === "string" && value.includes("blob.vercel-storage.com")) into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collect(item, into));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collect(item, into));
}

function isPublicKeepPath(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return (
      path.includes("/music/") ||
      path.includes("/showcase") ||
      path.includes("/marketing") ||
      path.includes("/brand/")
    );
  } catch {
    return false;
  }
}

async function headBytes(url: string): Promise<number> {
  try {
    const head = await fetch(url, { method: "HEAD" });
    const length = Number(head.headers.get("content-length"));
    if (head.ok && Number.isFinite(length) && length > 0) return Math.floor(length);
    const ranged = await fetch(url, { headers: { range: "bytes=0-0" } });
    const range = ranged.headers.get("content-range");
    const total = range?.split("/")[1];
    const parsed = total ? Number(total) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

async function main() {
  const projects = await prisma.animationProject.findMany({
    select: {
      id: true,
      ownerId: true,
      title: true,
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

  const unique = new Map<string, { owners: Set<string>; projects: Set<string> }>();
  const byOwner = new Map<string, Set<string>>();
  const byProject = new Map<string, Set<string>>();
  let publicRefs = 0;
  let duplicateRefs = 0;
  const seenCounts = new Map<string, number>();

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
    publicRefs += urls.size;
    byProject.set(project.id, urls);
    const ownerSet = byOwner.get(project.ownerId) ?? new Set<string>();
    for (const url of urls) {
      ownerSet.add(url);
      seenCounts.set(url, (seenCounts.get(url) ?? 0) + 1);
      const current = unique.get(url) ?? { owners: new Set<string>(), projects: new Set<string>() };
      current.owners.add(project.ownerId);
      current.projects.add(project.id);
      unique.set(url, current);
    }
    byOwner.set(project.ownerId, ownerSet);
  }
  for (const count of seenCounts.values()) if (count > 1) duplicateRefs += 1;

  const library = await prisma.studioLibraryAsset.findMany({
    select: { ownerId: true, previewUrl: true, downloadUrl: true },
  });
  for (const row of library) {
    for (const url of [row.previewUrl, row.downloadUrl]) {
      if (!url?.includes("blob.vercel-storage.com")) continue;
      const current = unique.get(url) ?? { owners: new Set<string>(), projects: new Set<string>() };
      current.owners.add(row.ownerId);
      unique.set(url, current);
      const ownerSet = byOwner.get(row.ownerId) ?? new Set<string>();
      ownerSet.add(url);
      byOwner.set(row.ownerId, ownerSet);
    }
  }

  let totalBytes = 0;
  let measured = 0;
  let unmeasured = 0;
  let keepPublic = 0;
  let protectedFiles = 0;
  const urls = [...unique.keys()];
  for (const url of urls) {
    const bytes = await headBytes(url);
    if (bytes > 0) {
      totalBytes += bytes;
      measured += 1;
    } else {
      unmeasured += 1;
    }
    if (isPublicKeepPath(url)) keepPublic += 1;
    const meta = unique.get(url);
    if (meta && [...meta.projects].some((id) => PROTECTED_PROJECT_IDS.has(id))) protectedFiles += 1;
  }

  const gb = totalBytes / (1024 ** 3);
  const copyOps = urls.length;
  const migrationCost = (copyOps * 2 * 5) / 1_000_000 + gb * 0.05;
  const monthlyStorage = gb * 0.023;
  const monthlyTransferLow = gb * 0.05;
  const monthlyTransferPrivate = gb * 0.05 + gb * 0.05;

  const ownerCounts = [...byOwner.entries()]
    .map(([, files], index) => ({ account: index + 1, files: files.size }))
    .sort((a, b) => b.files - a.files);
  const projectCounts = [...byProject.entries()]
    .map(([, files], index) => ({ production: index + 1, files: files.size }))
    .filter((row) => row.files > 0)
    .sort((a, b) => b.files - a.files);

  console.log(JSON.stringify({
    mode: "dry-run",
    mutated: false,
    publicBlobRefs: publicRefs,
    duplicateBlobRefs: duplicateRefs,
    LEGACY_UNIQUE_FILES_COUNT: urls.length,
    measuredFiles: measured,
    unmeasuredFiles: unmeasured,
    LEGACY_TOTAL_STORAGE_GB: Number(gb.toFixed(4)),
    totalBytes,
    accountsWithMedia: ownerCounts.length,
    filesPerAccount: ownerCounts,
    productionsWithMedia: projectCounts.length,
    filesPerProduction: projectCounts.slice(0, 20),
    protectedProductionFiles: protectedFiles,
    publicAssetsToKeep: keepPublic,
    ESTIMATED_MIGRATION_COST: Number(migrationCost.toFixed(4)),
    ESTIMATED_MONTHLY_STORAGE_COST: Number(monthlyStorage.toFixed(4)),
    estimatedMonthlyPublicTransferCost: Number(monthlyTransferLow.toFixed(4)),
    estimatedMonthlyPrivateDeliveryCost: Number(monthlyTransferPrivate.toFixed(4)),
    HISTORICAL_MIGRATION_READY_FOR_APPROVAL: true,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "inventory failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
