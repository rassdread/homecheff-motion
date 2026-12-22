/**
 * Read-only 5.66C inventory reconciliation.
 * Prints counts and writes a URL-free manifest. Never prints URLs or tokens.
 * Does not copy, rewrite, or delete blobs.
 */

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { list } from "@vercel/blob";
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

const PUBLIC_KEEP_PREFIXES = new Set([
  "music",
  "workplace-photos",
  "recipe-photos",
  "profile-photos",
  "garden-photos",
  "products",
  "avatars",
  "delivery-vehicle-photos",
  "delivery-profile-photos",
  "affiliate-media",
]);

type Ref = {
  source: string;
  ownerId: string | null;
  projectId: string | null;
};

type Candidate = {
  id: string;
  owners: Set<string>;
  projects: Set<string>;
  sources: Set<string>;
  refs: number;
  bytes: number;
  measured: boolean;
  classification: string;
  protectedProduction: boolean;
  pathnamePrefix: string;
};

function isBlobUrl(value: string): boolean {
  return value.includes("blob.vercel-storage.com");
}

function fileId(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 16);
}

function pathnameOf(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\/+/, "");
  } catch {
    return "";
  }
}

function prefixOf(pathname: string): string {
  return pathname.split("/")[0] || "(root)";
}

function classify(pathname: string, sources: Set<string>): string {
  const prefix = prefixOf(pathname);
  if (PUBLIC_KEEP_PREFIXES.has(prefix) || pathname.includes("/music/") || pathname.includes("/showcase")) {
    return "keep_public";
  }
  if ([...sources].some((source) => source.startsWith("showcase"))) return "keep_public";
  if (prefix === "studio" || prefix === "motion" || prefix === "uploads" || prefix === "videos" || prefix === "px4a-export" || prefix === "production" || prefix === "editor") {
    return "migrate_private_candidate";
  }
  return "review_before_keep_public";
}

function collect(value: unknown, into: Set<string>) {
  if (typeof value === "string" && isBlobUrl(value)) into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collect(item, into));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collect(item, into));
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

async function listStore(token: string) {
  const blobs: { pathname: string; size: number; url: string }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token, cursor, limit: 1000 });
    for (const blob of page.blobs) {
      blobs.push({ pathname: blob.pathname, size: blob.size || 0, url: blob.url });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

function addRef(map: Map<string, Ref[]>, url: string | null | undefined, ref: Ref) {
  if (!url || !isBlobUrl(url)) return;
  const listForUrl = map.get(url) ?? [];
  listForUrl.push(ref);
  map.set(url, listForUrl);
}

async function main() {
  const publicToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!publicToken) throw new Error("public blob token missing");

  const refs = new Map<string, Ref[]>();
  const projectScanUrls = new Map<string, Set<string>>();

  const projects = await prisma.animationProject.findMany({
    select: {
      id: true,
      ownerId: true,
      studioHandoffJson: true,
      instantPreviousFinalVideoUrl: true,
      instantCleanFinalVideoUrl: true,
      images: { select: { previewUrl: true, viduInputUrl: true, instantTextPatches: true, posterMotionLayersJson: true } },
      transitions: { select: { outputVideoUrl: true } },
      exports: { select: { outputVideoUrl: true } },
      languageExports: { select: { outputVideoUrl: true, sourceFinalVideoUrl: true, sourceCleanVideoUrl: true } },
      renderVersions: { select: { finalVideoUrl: true, cleanVideoUrl: true, settingsSnapshot: true } },
    },
  });

  let originalProjectPublicRefs = 0;
  for (const project of projects) {
    const original = new Set<string>();
    collect(project.studioHandoffJson, original);
    collect(project.instantPreviousFinalVideoUrl, original);
    collect(project.instantCleanFinalVideoUrl, original);
    for (const row of project.images) collect(row.previewUrl, original);
    for (const row of project.transitions) collect(row.outputVideoUrl, original);
    for (const row of project.exports) collect(row.outputVideoUrl, original);
    for (const row of project.languageExports) {
      collect(row.outputVideoUrl, original);
      collect(row.sourceFinalVideoUrl, original);
      collect(row.sourceCleanVideoUrl, original);
    }
    for (const row of project.renderVersions) {
      collect(row.finalVideoUrl, original);
      collect(row.cleanVideoUrl, original);
      collect(row.settingsSnapshot, original);
    }
    originalProjectPublicRefs += original.size;
    projectScanUrls.set(project.id, original);
    for (const url of original) {
      addRef(refs, url, { source: "project_scan", ownerId: project.ownerId, projectId: project.id });
    }

    const hidden = new Set<string>();
    for (const row of project.images) {
      collect(row.viduInputUrl, hidden);
      collect(row.instantTextPatches, hidden);
      collect(row.posterMotionLayersJson, hidden);
    }
    for (const url of hidden) {
      if (!original.has(url)) {
        addRef(refs, url, { source: "project_hidden", ownerId: project.ownerId, projectId: project.id });
      }
    }
  }

  const library = await prisma.studioLibraryAsset.findMany({
    select: { ownerId: true, projectId: true, previewUrl: true, downloadUrl: true, metadataJson: true },
  });
  for (const row of library) {
    addRef(refs, row.previewUrl, { source: "library", ownerId: row.ownerId, projectId: row.projectId });
    addRef(refs, row.downloadUrl, { source: "library", ownerId: row.ownerId, projectId: row.projectId });
    const extra = new Set<string>();
    collect(row.metadataJson, extra);
    for (const url of extra) addRef(refs, url, { source: "library_metadata", ownerId: row.ownerId, projectId: row.projectId });
  }

  const versions = await prisma.studioLibraryAssetVersion.findMany({
    select: { previewUrl: true, downloadUrl: true, metadataJson: true, asset: { select: { ownerId: true, projectId: true } } },
  });
  for (const row of versions) {
    addRef(refs, row.previewUrl, { source: "library_version", ownerId: row.asset.ownerId, projectId: row.asset.projectId });
    addRef(refs, row.downloadUrl, { source: "library_version", ownerId: row.asset.ownerId, projectId: row.asset.projectId });
    const extra = new Set<string>();
    collect(row.metadataJson, extra);
    for (const url of extra) addRef(refs, url, { source: "library_version_metadata", ownerId: row.asset.ownerId, projectId: row.asset.projectId });
  }

  const characters = await prisma.studioCharacter.findMany({
    select: {
      ownerId: true,
      referenceImageUrl: true,
      mouthClosedAssetUrl: true,
      mouthSmallAssetUrl: true,
      mouthMediumAssetUrl: true,
      mouthWideAssetUrl: true,
    },
  });
  for (const row of characters) {
    for (const url of [row.referenceImageUrl, row.mouthClosedAssetUrl, row.mouthSmallAssetUrl, row.mouthMediumAssetUrl, row.mouthWideAssetUrl]) {
      addRef(refs, url, { source: "character", ownerId: row.ownerId, projectId: null });
    }
  }

  for (const row of await prisma.studioCharacterVoiceHistory.findMany({
    select: { snapshotJson: true, character: { select: { ownerId: true } } },
  })) {
    const extra = new Set<string>();
    collect(row.snapshotJson, extra);
    for (const url of extra) addRef(refs, url, { source: "character_voice_history", ownerId: row.character.ownerId, projectId: null });
  }
  for (const row of await prisma.studioLocation.findMany({ select: { ownerId: true, referenceImageUrl: true } })) {
    addRef(refs, row.referenceImageUrl, { source: "location", ownerId: row.ownerId, projectId: null });
  }
  for (const row of await prisma.studioProp.findMany({ select: { ownerId: true, referenceImageUrl: true } })) {
    addRef(refs, row.referenceImageUrl, { source: "prop", ownerId: row.ownerId, projectId: null });
  }
  for (const row of await prisma.studioSceneImage.findMany({
    select: { imageUrl: true, thumbnailUrl: true, scene: { select: { storyboard: { select: { ownerId: true } } } } },
  })) {
    addRef(refs, row.imageUrl, { source: "scene_image", ownerId: row.scene.storyboard.ownerId, projectId: null });
    addRef(refs, row.thumbnailUrl, { source: "scene_image", ownerId: row.scene.storyboard.ownerId, projectId: null });
  }
  for (const row of await prisma.studioStoryboardVoice.findMany({
    select: { audioUrl: true, storyboard: { select: { ownerId: true } } },
  })) {
    addRef(refs, row.audioUrl, { source: "storyboard_voice", ownerId: row.storyboard.ownerId, projectId: null });
  }
  for (const row of await prisma.studioShowcaseItem.findMany({ select: { mediaUrl: true, thumbnailUrl: true, posterUrl: true } })) {
    addRef(refs, row.mediaUrl, { source: "showcase", ownerId: null, projectId: null });
    addRef(refs, row.thumbnailUrl, { source: "showcase", ownerId: null, projectId: null });
    addRef(refs, row.posterUrl, { source: "showcase", ownerId: null, projectId: null });
  }
  for (const row of await prisma.tikTokConnection.findMany({ select: { userId: true, avatarUrl: true } })) {
    addRef(refs, row.avatarUrl, { source: "tiktok_avatar", ownerId: row.userId, projectId: null });
  }

  const originalUnique = new Set<string>();
  const originalSeen = new Map<string, number>();
  for (const urls of projectScanUrls.values()) {
    for (const url of urls) {
      originalUnique.add(url);
      originalSeen.set(url, (originalSeen.get(url) ?? 0) + 1);
    }
  }
  for (const row of library) {
    for (const url of [row.previewUrl, row.downloadUrl]) {
      if (url && isBlobUrl(url)) originalUnique.add(url);
    }
  }

  const store = await listStore(publicToken);
  const storeByUrl = new Map(store.map((blob) => [blob.url, blob]));
  const storeByPath = new Map(store.map((blob) => [blob.pathname, blob]));

  const dbUrls = [...refs.keys()];
  const candidates: Candidate[] = [];
  let unmeasured = 0;
  const unmeasuredReasons: Record<string, number> = {};

  for (const url of dbUrls) {
    const meta = refs.get(url) ?? [];
    const owners = new Set(meta.map((item) => item.ownerId).filter((value): value is string => Boolean(value)));
    const projectsForUrl = new Set(meta.map((item) => item.projectId).filter((value): value is string => Boolean(value)));
    const sources = new Set(meta.map((item) => item.source));
    const pathname = pathnameOf(url);
    let bytes = storeByUrl.get(url)?.size || storeByPath.get(pathname)?.size || 0;
    let measured = bytes > 0;
    if (!measured) {
      bytes = await headBytes(url);
      measured = bytes > 0;
    }
    if (!measured) {
      unmeasured += 1;
      const inStore = storeByUrl.has(url) || storeByPath.has(pathname);
      const reason = inStore ? "in_store_zero_or_unreadable" : "missing_from_public_store";
      unmeasuredReasons[reason] = (unmeasuredReasons[reason] ?? 0) + 1;
    }
    candidates.push({
      id: fileId(url),
      owners,
      projects: projectsForUrl,
      sources,
      refs: meta.length,
      bytes,
      measured,
      classification: classify(pathname, sources),
      protectedProduction: [...projectsForUrl].some((id) => PROTECTED_PROJECT_IDS.has(id)),
      pathnamePrefix: prefixOf(pathname),
    });
  }

  const originalUnmeasured: { id: string; reason: string; prefix: string }[] = [];
  for (const url of originalUnique) {
    const pathname = pathnameOf(url);
    const listed = storeByUrl.get(url)?.size || storeByPath.get(pathname)?.size || 0;
    if (listed > 0) continue;
    const bytes = await headBytes(url);
    if (bytes > 0) continue;
    originalUnmeasured.push({
      id: fileId(url),
      reason: storeByUrl.has(url) || storeByPath.has(pathname) ? "in_store_zero_or_unreadable" : "missing_from_public_store",
      prefix: prefixOf(pathname),
    });
  }

  const referencedPathnames = new Set(dbUrls.map(pathnameOf).filter(Boolean));
  const referencedUrls = new Set(dbUrls);
  const unreferenced = store.filter((blob) => !referencedUrls.has(blob.url) && !referencedPathnames.has(blob.pathname));
  const unreferencedByPrefix = new Map<string, { files: number; bytes: number }>();
  for (const blob of unreferenced) {
    const prefix = prefixOf(blob.pathname);
    const current = unreferencedByPrefix.get(prefix) ?? { files: 0, bytes: 0 };
    current.files += 1;
    current.bytes += blob.size;
    unreferencedByPrefix.set(prefix, current);
  }

  const studioPrefix = store.filter((blob) => prefixOf(blob.pathname) === "studio");
  const studioReferenced = studioPrefix.filter((blob) => referencedPathnames.has(blob.pathname) || referencedUrls.has(blob.url));
  const studioUnreferenced = studioPrefix.filter((blob) => !referencedPathnames.has(blob.pathname) && !referencedUrls.has(blob.url));

  const multiProject = candidates.filter((item) => item.projects.size > 1).length;
  const multiAccount = candidates.filter((item) => item.owners.size > 1).length;
  const migrate = candidates.filter((item) => item.classification === "migrate_private_candidate");
  const review = candidates.filter((item) => item.classification === "review_before_keep_public");
  const keepPublic = candidates.filter((item) => item.classification === "keep_public");
  const migrateBytes = migrate.reduce((sum, item) => sum + item.bytes, 0);
  const migrateGb = migrateBytes / 1024 ** 3;

  const ordered = [...migrate].sort((a, b) => {
    if (a.protectedProduction !== b.protectedProduction) return a.protectedProduction ? 1 : -1;
    return b.bytes - a.bytes;
  });

  const manifest = {
    generatedAt: new Date().toISOString(),
    mutated: false,
    files: ordered.map((item, index) => ({
      id: item.id,
      owners: item.owners.size,
      ownerIds: [...item.owners].sort(),
      projects: item.projects.size,
      projectIds: [...item.projects].sort(),
      sources: [...item.sources].sort(),
      refs: item.refs,
      bytes: item.bytes,
      measured: item.measured,
      classification: item.classification,
      protectedProduction: item.protectedProduction,
      prefix: item.pathnamePrefix,
      migrationOrder: index + 1,
      estimatedCopyCostUsd: Number(((2 * 5) / 1_000_000 + (item.bytes / 1024 ** 3) * 0.05).toFixed(6)),
    })),
  };
  writeFileSync("docs/fase566c-migration-manifest.json", JSON.stringify(manifest, null, 2));

  const hiddenOnly = candidates.filter((item) => ![...item.sources].includes("project_scan") && ![...item.sources].includes("library")).length;
  const originalDuplicateRefs = [...originalSeen.values()].filter((count) => count > 1).length;

  console.log(JSON.stringify({
    mode: "reconcile",
    mutated: false,
    originalProjectPublicRefs,
    originalDuplicateProjectRefs: originalDuplicateRefs,
    originalUniqueIncludingLibrary: originalUnique.size,
    expandedDbBlobUrls: dbUrls.length,
    hiddenOrExtraDbBlobUrls: hiddenOnly,
    multiProjectFiles: multiProject,
    multiAccountFiles: multiAccount,
    measuredExpanded: candidates.filter((item) => item.measured).length,
    unmeasuredExpanded: unmeasured,
    unmeasuredReasons,
    originalUnmeasuredCount: originalUnmeasured.length,
    originalUnmeasured,
    publicStoreFiles: store.length,
    publicStoreBytes: store.reduce((sum, blob) => sum + blob.size, 0),
    unreferencedPublicFiles: unreferenced.length,
    unreferencedPublicBytes: unreferenced.reduce((sum, blob) => sum + blob.size, 0),
    unreferencedByPrefix: [...unreferencedByPrefix.entries()]
      .map(([prefix, value]) => ({ prefix, files: value.files, gb: Number((value.bytes / 1024 ** 3).toFixed(4)) }))
      .sort((a, b) => b.files - a.files),
    studioPrefixFiles: studioPrefix.length,
    studioPrefixReferenced: studioReferenced.length,
    studioPrefixUnreferenced: studioUnreferenced.length,
    studioPrefixUnreferencedBytes: studioUnreferenced.reduce((sum, blob) => sum + blob.size, 0),
    migrateCandidates: migrate.length,
    reviewBeforeKeepPublic: review.length,
    keepPublicReferenced: keepPublic.length,
    migrateBytes,
    migrateGb: Number(migrateGb.toFixed(4)),
    protectedMigrateCandidates: migrate.filter((item) => item.protectedProduction).length,
    estimatedMigrationCostUsd: Number((((migrate.length * 2 * 5) / 1_000_000) + migrateGb * 0.05).toFixed(4)),
    estimatedMonthlyDualStorageUsd: Number((migrateGb * 0.023).toFixed(4)),
    manifestFiles: manifest.files.length,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "reconcile failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
