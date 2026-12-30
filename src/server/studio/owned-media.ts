import { prisma } from "@/lib/prisma";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";
import { isBlobStorageUrl, isCustomerMediaPath } from "@/lib/studio-media-classification";

export type OwnedMediaKind =
  | "image"
  | "transition"
  | "render"
  | "render-clean"
  | "export"
  | "language"
  | "previous"
  | "clean"
  | "thumb"
  | "export-latest"
  | "transition-first"
  | "live-plate"
  | "live-speech"
  | "live-preview"
  | "live-motion"
  | "live-audio"
  | "live-dialogue"
  | "live-commercial"
  | "live-sfx"
  | "live-music"
  | "live-subtitled"
  | "live-srt"
  | "live-version-plate"
  | "live-previous";

function https(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.startsWith("https://") ? trimmed : null;
}

export function privateVersionPlate(ownerId: string, value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      url.hostname.endsWith(".private.blob.vercel-storage.com") &&
      [`/studio/${ownerId}/`, `/production/${ownerId}/`].some((prefix) => url.pathname.startsWith(prefix)) ? url.href : null;
  } catch { return null; }
}

export async function resolveOwnedMediaUrl(input: {
  ownerId: string;
  projectId: string;
  kind: string;
  id: string;
}): Promise<string | null> {
  if (input.kind === "live-version-plate") {
    const key = /^([1-9]\d{0,9})-([1-9]\d?)$/.exec(input.id);
    if (!key || Number(key[1]) > 2_147_483_647) return null;
    const row = await prisma.projectRenderVersion.findFirst({
      where: { projectId: input.projectId, project: { ownerId: input.ownerId }, status: "completed", renderVersionNumber: Number(key[1]) },
      select: { settingsSnapshot: true },
    });
    const snapshot = row?.settingsSnapshot as { editableTimeline?: { shots?: { plateUrl?: unknown }[] } } | undefined;
    return privateVersionPlate(input.ownerId, snapshot?.editableTimeline?.shots?.[Number(key[2]) - 1]?.plateUrl);
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.ownerId },
    select: {
      id: true,
      instantPreviousFinalVideoUrl: true,
      instantCleanFinalVideoUrl: true,
      images: { select: { id: true, previewUrl: true }, orderBy: { order: "asc" } },
      transitions: { select: { id: true, outputVideoUrl: true, status: true }, orderBy: { order: "asc" } },
      exports: { select: { id: true, outputVideoUrl: true }, orderBy: { createdAt: "desc" } },
      languageExports: { select: { id: true, outputVideoUrl: true, sourceFinalVideoUrl: true, sourceCleanVideoUrl: true } },
      renderVersions: { select: { id: true, renderVersionNumber: true, finalVideoUrl: true, cleanVideoUrl: true } },
    },
  });
  if (!project) return null;
  if (input.kind === "image") return https(project.images.find((row) => row.id === input.id)?.previewUrl);
  if (input.kind === "transition") return https(project.transitions.find((row) => row.id === input.id)?.outputVideoUrl);
  if (input.kind === "export") return https(project.exports.find((row) => row.id === input.id)?.outputVideoUrl);
  if (input.kind === "previous") return https(project.instantPreviousFinalVideoUrl);
  if (input.kind === "clean") return https(project.instantCleanFinalVideoUrl);
  if (input.kind === "thumb") return https(project.images[0]?.previewUrl);
  if (input.kind === "export-latest") return https(project.exports[0]?.outputVideoUrl);
  if (input.kind === "transition-first") {
    return https(project.transitions.find((row) => row.outputVideoUrl)?.outputVideoUrl);
  }
  if (input.kind === "language") {
    const row = project.languageExports.find((item) => item.id === input.id);
    return https(row?.outputVideoUrl) ?? https(row?.sourceFinalVideoUrl) ?? https(row?.sourceCleanVideoUrl);
  }
  if (input.kind === "render" || input.kind === "render-clean") {
    const version = Number(input.id);
    const row = project.renderVersions.find((item) => item.renderVersionNumber === version || item.id === input.id);
    return input.kind === "render-clean" ? https(row?.cleanVideoUrl) : https(row?.finalVideoUrl);
  }
  if (input.kind === "live-plate" || input.kind === "live-speech" || input.kind === "live-preview" || input.kind === "live-motion" || input.kind === "live-audio" || input.kind === "live-dialogue" || input.kind === "live-commercial" || input.kind === "live-sfx" || input.kind === "live-music" || input.kind === "live-subtitled" || input.kind === "live-srt" || input.kind === "live-previous") {
    const liveProject = await prisma.animationProject.findFirst({
      where: { id: input.projectId, ownerId: input.ownerId },
      select: { studioHandoffJson: true, renderVersions: { select: { renderVersionNumber: true, settingsSnapshot: true } } },
    });
    const { readLiveProductionState } = await import("@/server/studio/live-montage-job");
    const live = readLiveProductionState(liveProject?.studioHandoffJson);
    if (!live) return null;
    if (input.kind === "live-preview") {
      return live.fullUrl?.trim() || live.masterUrl?.trim() || live.subtitledUrl?.trim() || live.shots.find((item) => item.motionUrl)?.motionUrl?.trim() || null;
    }
    if (input.kind === "live-motion") {
      const shot = live.shots.find((item) => item.id === input.id) ?? live.shots[0];
      return shot?.motionUrl?.trim() || null;
    }
    if (input.kind === "live-audio") return live.audioMasterUrl?.trim() || null;
    if (input.kind === "live-dialogue") return live.dialogueStemUrl?.trim() || null;
    if (input.kind === "live-commercial") return live.commercialStemUrl?.trim() || null;
    if (input.kind === "live-sfx") return live.sfxStemUrl?.trim() || null;
    if (input.kind === "live-music") return live.standaloneMusicUrl?.trim() || null;
    if (input.kind === "live-subtitled") return live.subtitledUrl?.trim() || null;
    if (input.kind === "live-srt") return live.srtUrl?.trim() || live.vttUrl?.trim() || null;
    if (input.kind === "live-previous") {
      const version = Number(input.id);
      const row = liveProject?.renderVersions.find((item) => item.renderVersionNumber === version);
      const snapshot = row?.settingsSnapshot && typeof row.settingsSnapshot === "object" && !Array.isArray(row.settingsSnapshot)
        ? row.settingsSnapshot as { fullUrl?: string; liveMasterUrl?: string }
        : null;
      return snapshot?.fullUrl?.trim() || snapshot?.liveMasterUrl?.trim() || null;
    }
    if (input.kind === "live-plate" && input.id.endsWith("-end")) {
      const shot = live.shots.find((item) => item.id === input.id.slice(0, -4));
      return shot?.endPlateUrl?.trim() || null;
    }
    const shot = live.shots.find((item) => item.id === input.id);
    const stored = input.kind === "live-speech" ? shot?.speechUrl : shot?.plateUrl;
    return stored?.trim() || null;
  }
  return null;
}

export async function resolveCustomerSuppliedMediaUrl(ownerId: string, value: string): Promise<string | null> {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isCustomerMediaPath(trimmed)) {
    const url = new URL(trimmed, "https://studio.homecheff.eu");
    if (url.pathname === "/api/studio/owned-media") {
      return resolveOwnedMediaUrl({
        ownerId,
        projectId: url.searchParams.get("projectId")?.trim() ?? "",
        kind: url.searchParams.get("kind")?.trim() ?? "",
        id: url.searchParams.get("id")?.trim() ?? "",
      });
    }
    if (url.pathname.startsWith("/api/studio/library/media/")) {
      const assetId = decodeURIComponent(url.pathname.slice("/api/studio/library/media/".length));
      const asset = await prisma.studioLibraryAsset.findFirst({
        where: { id: assetId, ownerId, deletedAt: null },
        select: { previewUrl: true, downloadUrl: true },
      });
      return https(asset?.downloadUrl) ?? https(asset?.previewUrl);
    }
    const { resolveCustomerAssetMediaUrl } = await import("@/server/studio/customer-asset-media");
    return resolveCustomerAssetMediaUrl(ownerId, trimmed);
  }
  if (!trimmed.startsWith("https://")) return null;
  const ownedImage = await prisma.animationImage.findFirst({
    where: { previewUrl: trimmed, project: { ownerId } },
    select: { previewUrl: true },
  });
  if (ownedImage?.previewUrl) return ownedImage.previewUrl;
  const ownedLibrary = await prisma.studioLibraryAsset.findFirst({
    where: {
      ownerId,
      deletedAt: null,
      OR: [{ previewUrl: trimmed }, { downloadUrl: trimmed }],
    },
    select: { previewUrl: true },
  });
  if (ownedLibrary) return trimmed;
  if (isBlobStorageUrl(trimmed)) return null;
  return trimmed;
}

export async function streamOwnedMedia(input: {
  ownerId: string;
  projectId: string;
  kind: string;
  id: string;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const stored = await resolveOwnedMediaUrl(input);
  if (stored?.startsWith("/api/studio/live-local-media/")) {
    const { readLiveLocalMedia } = await import("@/server/studio/live-local-media");
    const media = await readLiveLocalMedia(stored).catch(() => null);
    if (!media) return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
    return new Response(new Uint8Array(media.bytes), {
      headers: {
        "Content-Type": media.contentType,
        "Cache-Control": "private, no-store",
        "Content-Disposition": input.download ? "attachment" : "inline",
      },
    });
  }
  if (!stored || (!isBlobStorageUrl(stored) && !stored.startsWith("https://"))) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  if (!isBlobStorageUrl(stored)) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const upstream = await fetchStudioBlob(stored, input.range);
  if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") || "application/octet-stream",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": input.download ? "attachment" : "inline",
  });
  const length = upstream.headers.get("content-length");
  const contentRange = upstream.headers.get("content-range");
  if (length) headers.set("Content-Length", length);
  if (contentRange) headers.set("Content-Range", contentRange);
  return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers });
}
