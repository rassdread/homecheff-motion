/** Shared JSON shapes for S.5 library APIs. */

import type { StudioCreativeProjectRow } from "@/server/studio-library/creative-project-service";
import type { StudioLibraryAssetRow } from "@/server/studio-library/library-asset-service";
import { toSearchableLibraryAsset } from "@/server/studio-library/library-asset-service";
import { customerLibraryMediaUrl, isBlobStorageUrl } from "@/lib/studio-media-classification";

function customerFacingLibraryUrl(assetId: string, value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/studio/library/media/")) return trimmed;
  if (isBlobStorageUrl(trimmed)) return customerLibraryMediaUrl(assetId);
  return trimmed;
}

function customerTechnical(metadata: StudioLibraryAssetRow["metadataJson"]) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const media = (metadata as { media?: unknown }).media;
  if (!media || typeof media !== "object" || Array.isArray(media)) return null;
  const row = media as Record<string, unknown>;
  return {
    bytes: typeof row.bytes === "number" ? row.bytes : null,
    playback: typeof row.playback === "string" ? row.playback : null,
    videoCodec: typeof row.videoCodec === "string" ? row.videoCodec : null,
    audioCodec: typeof row.audioCodec === "string" ? row.audioCodec : null,
    hasAudio: row.hasAudio === true,
    subtitleStreams: typeof row.subtitleStreams === "number" ? row.subtitleStreams : 0,
    shots: Array.isArray(row.shots) ? row.shots.slice(0, 24) : [],
    shotSource: typeof row.shotSource === "string" ? row.shotSource : null,
    coverage: typeof row.coverage === "string" ? row.coverage : null,
    technicalStatus: typeof row.technicalStatus === "string" ? row.technicalStatus : null,
    semanticStatus: typeof row.semanticStatus === "string" ? row.semanticStatus : null,
  };
}

export function serializeCreativeProject(row: StudioCreativeProjectRow) {
  return {
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    description: row.description,
    status: row.status,
    pinned: row.pinned,
    favorite: row.favorite,
    storyboardId: row.storyboardId,
    animationProjectId: row.animationProjectId,
    homeCheffProjectId: row.homeCheffProjectId,
    editorCanvasProjectId: row.editorCanvasProjectId,
    coverAssetId: row.coverAssetId,
    tags: Array.isArray(row.tagsJson) ? row.tagsJson : [],
    lastOpenedAt: row.lastOpenedAt?.toISOString() ?? null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeLibraryAsset(row: StudioLibraryAssetRow) {
  const searchable = toSearchableLibraryAsset(row);
  return {
    id: row.id,
    ownerId: row.ownerId,
    projectId: row.projectId,
    family: row.family,
    category: row.category,
    title: row.title,
    description: row.description,
    tags: searchable.tags ?? [],
    origin: row.origin,
    status: row.status,
    favorite: row.favorite,
    previewUrl: customerFacingLibraryUrl(row.id, row.previewUrl),
    downloadUrl: customerFacingLibraryUrl(row.id, row.downloadUrl),
    storageKey: customerFacingLibraryUrl(row.id, row.storageKey) || row.storageKey || null,
    mimeType: row.mimeType || null,
    backingStore: row.backingStore,
    sourceKind: row.sourceKind,
    sourceId: row.sourceId,
    parentAssetId: row.parentAssetId,
    generationJobId: row.generationJobId,
    promptSummary: row.promptSummary || null,
    aiModel: row.aiModel || null,
    generator: row.generator || null,
    creditsSpent: row.creditsSpent,
    width: row.width,
    height: row.height,
    durationSeconds: row.durationSeconds,
    language: row.language || null,
    aspectRatio: row.aspectRatio || null,
    usageCount: row.usageCount,
    technical: customerTechnical(row.metadataJson),
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
