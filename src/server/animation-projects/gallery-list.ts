import type { AnimationPresetId } from "@/lib/animation-presets";
import { getAnimationPreset, validateAnimationPresetId } from "@/lib/animation-presets";
import { getTotalVideoDurationSeconds } from "@/lib/animation-duration";
import { resolvePublicFinalVideoUrl } from "@/lib/final-video-storage";
import { normalizeGalleryRebuildMeta } from "@/server/animation-projects/gallery-list-rebuild-meta";
import { resolveProjectDisplayStatus } from "@/lib/project-display-status";
import { resolveProjectDisplayTitle } from "@/lib/project-display-title";
import type { AnimationProjectListItem } from "@/types/animation-api";
import { customerOwnedMediaUrl, isBlobStorageUrl } from "@/lib/studio-media-classification";

function customerGalleryUrl(
  projectId: string,
  value: string | null,
  kind: "thumb" | "export-latest" | "previous" | "transition-first",
): string | null {
  if (!value) return null;
  if (isBlobStorageUrl(value)) return customerOwnedMediaUrl({ projectId, kind, id: projectId });
  return value;
}

export type GalleryListPrismaRow = {
  id: string;
  title?: string | null;
  sourceProjectId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  status: string;
  projectType?: string | null;
  instantOutputDurationSeconds?: number | null;
  instantSelectedChips?: unknown;
  instantUserIntent?: string | null;
  stylePreset?: string | null;
  presetId: string;
  intent: string | null;
  advancedSettingsEnabled: boolean;
  viduResolution: string | null;
  viduDurationSeconds: number | null;
  estimatedCredits: number | null;
  images: { previewUrl: string | null }[];
  _count: { images: number; transitions: number };
  exports: {
    status: string;
    progress: number;
    outputVideoUrl: string | null;
    errorMessage: string | null;
  }[];
  transitions: { status: string; outputVideoUrl: string | null }[];
  owner?: { email: string } | null;
  instantPreviousFinalVideoUrl?: string | null;
  instantFinalRebuildCount?: number;
  instantFinalRebuiltAt?: Date | null;
  instantFinalRebuildStatus?: string | null;
};

export function mapPrismaRowToAnimationProjectListItem(
  row: GalleryListPrismaRow,
  options: { includeOwnerEmail: boolean }
): AnimationProjectListItem {
  try {
    return mapPrismaRowToAnimationProjectListItemInner(row, options);
  } catch (error) {
    console.error("[gallery-list]", {
      phase: "mapRowFailed",
      projectId: row?.id ?? "unknown",
      message: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

function mapPrismaRowToAnimationProjectListItemInner(
  row: GalleryListPrismaRow,
  options: { includeOwnerEmail: boolean }
): AnimationProjectListItem {
  const rebuildMeta = normalizeGalleryRebuildMeta(row);
  const isInstantLike =
    row.projectType === "instant_premium" ||
    row.stylePreset === "food_promo" ||
    row.stylePreset === "clean_business" ||
    row.stylePreset === "social_boost" ||
    row.instantOutputDurationSeconds != null ||
    row.instantSelectedChips != null ||
    (row.instantUserIntent?.trim().length ?? 0) > 0;
  const presetId = validateAnimationPresetId(row.presetId)
    ? row.presetId
    : ("standard" as AnimationPresetId);
  const preset = getAnimationPreset(presetId);
  const secondsPerTransition =
    row.advancedSettingsEnabled && row.viduDurationSeconds != null && row.viduDurationSeconds > 0
      ? row.viduDurationSeconds
      : preset.durationSeconds;

  const imageCount = row._count.images;
  const transitionCount = row._count.transitions;
  const thumb = row.images[0]?.previewUrl?.trim() || null;

  const latest = row.exports[0] ?? null;
  const previousFinalUrl = row.instantPreviousFinalVideoUrl?.trim() ?? null;
  const transitions = row.transitions ?? [];
  const firstDone = transitions.find(
    (tr) => String(tr.status).toLowerCase() === "completed" && tr.outputVideoUrl?.trim()
  );
  const firstTransitionVideoUrl = firstDone?.outputVideoUrl?.trim() ?? null;
  const allTransitionsCompleted =
    transitionCount > 0 &&
    transitions.length === transitionCount &&
    transitions.every(
      (tr) =>
        String(tr.status).toLowerCase() === "completed" && Boolean(tr.outputVideoUrl?.trim())
    );

  const currentExportUrl = latest?.outputVideoUrl?.trim() || null;
  const resolvedExportUrl = currentExportUrl
    ? resolvePublicFinalVideoUrl({
        outputVideoUrl: currentExportUrl,
        exportStatus: latest?.status ?? row.status,
        projectStatus: row.status,
        rebuildStatus: rebuildMeta.rebuildStatus,
        rebuildCount: rebuildMeta.rebuildCount,
        rebuiltAt: rebuildMeta.rebuiltAt,
      })
    : null;

  const resolvedPreviousFinalUrl = previousFinalUrl
    ? resolvePublicFinalVideoUrl({
        outputVideoUrl: previousFinalUrl,
        exportStatus: "completed",
        projectStatus: row.status,
        rebuildStatus: rebuildMeta.rebuildStatus,
        rebuildCount: rebuildMeta.rebuildCount,
        rebuiltAt: rebuildMeta.rebuiltAt,
      })
    : null;

  const displayStatus = resolveProjectDisplayStatus({
    projectStatus: row.status,
    exportStatus: latest?.status,
    outputVideoUrl: resolvedExportUrl ?? currentExportUrl,
  });

  return {
    id: row.id,
    title: row.title?.trim() || null,
    displayTitle: resolveProjectDisplayTitle(row.title),
    sourceProjectId: row.sourceProjectId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    status: displayStatus,
    projectType: isInstantLike ? "instant_premium" : "classic",
    presetId: row.presetId,
    intent: row.intent,
    advancedSettingsEnabled: row.advancedSettingsEnabled,
    viduResolution: row.viduResolution,
    viduDurationSeconds: row.viduDurationSeconds,
    estimatedCredits: row.estimatedCredits,
    estimatedTotalDurationSeconds: getTotalVideoDurationSeconds(imageCount, secondsPerTransition),
    imageCount,
    transitionCount,
    latestExport: latest
      ? {
          status: displayStatus === "completed" ? "completed" : latest.status,
          progress: latest.progress,
          outputVideoUrl: customerGalleryUrl(row.id, resolvedExportUrl, "export-latest"),
          errorMessage: latest.errorMessage,
        }
      : null,
    previousFinalVideoUrl: customerGalleryUrl(row.id, resolvedPreviousFinalUrl, "previous"),
    thumbnailUrl: customerGalleryUrl(row.id, thumb, "thumb"),
    thumbnailFallbackUrl: customerGalleryUrl(row.id, thumb, "thumb"),
    firstTransitionVideoUrl: customerGalleryUrl(row.id, firstTransitionVideoUrl, "transition-first"),
    allTransitionsCompleted,
    ownerEmail:
      options.includeOwnerEmail && row.owner?.email ? row.owner.email : undefined,
  };
}
