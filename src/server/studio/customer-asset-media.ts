import { contentDispositionHeader } from "@/lib/content-disposition";
import { prisma } from "@/lib/prisma";
import { fetchStudioBlob, resolvePublicBlobUrlByPathname } from "@/lib/vercel-blob-config";
import { isBlobStorageUrl } from "@/lib/studio-media-classification";
import { parseCharacterVoiceProfilesJson } from "@/lib/studio-character-voice";
import { studioCharacterViewerCanView } from "@/server/studio/studio-character-access";
import { studioStoryboardViewerCanView } from "@/server/studio/studio-storyboard-access";
import { canAccessAdmin } from "@/server/auth/permissions";
import { listUserLibraryUploads } from "@/server/studio/studio-user-upload-library-blob";
import { listUserAudioLibraryAssets } from "@/server/studio/studio-user-audio-library-blob";
import { listUserGeneratedReferences } from "@/server/studio/list-user-generated-references";
import { voicePreviewBlobPathname } from "@/lib/studio-voice-preview-cache-key";
import type { SessionUser } from "@/server/auth/session";
import { privateImageThumb } from "@/server/studio/private-thumb";

function https(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.startsWith("https://") ? trimmed : null;
}

function localPath(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.startsWith("/") && !trimmed.startsWith("//") ? trimmed : null;
}

export async function streamStoredCustomerMedia(input: {
  stored: string | null | undefined;
  range?: string | null;
  download?: boolean;
  filename?: string;
}): Promise<Response> {
  const local = localPath(input.stored);
  if (local) {
    return new Response(null, { status: 307, headers: { Location: local } });
  }
  const stored = https(input.stored);
  if (!stored || !isBlobStorageUrl(stored)) {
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
    "Content-Disposition": contentDispositionHeader(input.download ? "attachment" : "inline", input.filename),
  });
  const length = upstream.headers.get("content-length");
  const contentRange = upstream.headers.get("content-range");
  if (length) headers.set("Content-Length", length);
  if (contentRange) headers.set("Content-Range", contentRange);
  return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers });
}

function characterStoredUrl(
  row: {
    referenceImageUrl: string;
    mouthClosedAssetUrl: string;
    mouthSmallAssetUrl: string;
    mouthMediumAssetUrl: string;
    mouthWideAssetUrl: string;
    voiceProfilesJson: unknown;
    referenceNotes?: string;
    appearanceMemory?: string;
  },
  kind: string,
  lang: string | null,
  refId?: string | null,
): string | null {
  if (kind === "portrait" || !kind) return row.referenceImageUrl;
  if (kind === "mouth-closed") return row.mouthClosedAssetUrl;
  if (kind === "mouth-small") return row.mouthSmallAssetUrl;
  if (kind === "mouth-medium") return row.mouthMediumAssetUrl;
  if (kind === "mouth-wide") return row.mouthWideAssetUrl;
  if (kind === "voice-ref") {
    const profiles = parseCharacterVoiceProfilesJson(row.voiceProfilesJson);
    const key = (lang || "nl").slice(0, 2) as keyof typeof profiles;
    return profiles[key]?.referenceAudioUrl ?? null;
  }
  if (kind === "reference" && refId) return nestedMediaUrl(row.referenceNotes, "[identity:refs]", refId);
  if (kind === "look" && refId) return nestedMediaUrl(row.appearanceMemory, "[identity:looks]", refId);
  return null;
}

function nestedMediaUrl(raw: string | null | undefined, marker: string, refId: string): string | null {
  const text = raw ?? "";
  const index = text.indexOf(marker);
  if (index === -1) return null;
  try {
    const parsed = JSON.parse(text.slice(index + marker.length).trim()) as {
      supporting?: Array<{ id?: string; imageUrl?: string }>;
      archive?: Array<{ id?: string; imageUrl?: string }>;
      looks?: Array<{ id?: string; imageUrl?: string }>;
    };
    const rows = [...(parsed.supporting ?? []), ...(parsed.archive ?? []), ...(parsed.looks ?? [])];
    return rows.find((row) => row.id === refId)?.imageUrl ?? null;
  } catch {
    return null;
  }
}

export async function streamCharacterMedia(input: {
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null };
  characterId: string;
  kind: string;
  lang?: string | null;
  refId?: string | null;
  range?: string | null;
  download?: boolean;
  thumb?: boolean;
}): Promise<Response> {
  const row = await prisma.studioCharacter.findUnique({
    where: { id: input.characterId },
    select: {
      id: true,
      ownerId: true,
      name: true,
      referenceImageUrl: true,
      mouthClosedAssetUrl: true,
      mouthSmallAssetUrl: true,
      mouthMediumAssetUrl: true,
      mouthWideAssetUrl: true,
      voiceProfilesJson: true,
      referenceNotes: true,
      appearanceMemory: true,
    },
  });
  if (!row || !studioCharacterViewerCanView(input.viewer, row)) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const streamed = await streamStoredCustomerMedia({
    stored: characterStoredUrl(row, input.kind || "portrait", input.lang ?? null, input.refId),
    range: input.thumb ? null : input.range,
    download: input.download,
    filename: row.name,
  });
  if (!input.thumb || !streamed.ok) return streamed;
  const bytes = Buffer.from(await streamed.arrayBuffer());
  const thumb = await privateImageThumb(bytes);
  return new Response(new Uint8Array(thumb), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": contentDispositionHeader("inline", row.name),
    },
  });
}

export async function resolveCharacterMediaUrl(input: {
  ownerId: string;
  characterId: string;
  kind: string;
  lang?: string | null;
  refId?: string | null;
}): Promise<string | null> {
  const row = await prisma.studioCharacter.findFirst({
    where: { id: input.characterId, ownerId: input.ownerId },
    select: {
      referenceImageUrl: true,
      mouthClosedAssetUrl: true,
      mouthSmallAssetUrl: true,
      mouthMediumAssetUrl: true,
      mouthWideAssetUrl: true,
      voiceProfilesJson: true,
      referenceNotes: true,
      appearanceMemory: true,
    },
  });
  if (!row) return null;
  return characterStoredUrl(row, input.kind || "portrait", input.lang ?? null, input.refId);
}

export async function streamLocationMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  locationId: string;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const row = await prisma.studioLocation.findUnique({
    where: { id: input.locationId },
    select: { id: true, ownerId: true, name: true, referenceImageUrl: true },
  });
  if (!row || (row.ownerId !== input.viewer.id && !canAccessAdmin(input.viewer))) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  return streamStoredCustomerMedia({
    stored: row.referenceImageUrl,
    range: input.range,
    download: input.download,
    filename: row.name,
  });
}

export async function streamPropMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  propId: string;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const row = await prisma.studioProp.findUnique({
    where: { id: input.propId },
    select: { id: true, ownerId: true, name: true, referenceImageUrl: true },
  });
  if (!row || (row.ownerId !== input.viewer.id && !canAccessAdmin(input.viewer))) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  return streamStoredCustomerMedia({
    stored: row.referenceImageUrl,
    range: input.range,
    download: input.download,
    filename: row.name,
  });
}

export async function streamSceneImageMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  imageId: string;
  variant?: string | null;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const row = await prisma.studioSceneImage.findUnique({
    where: { id: input.imageId },
    select: {
      id: true,
      imageUrl: true,
      thumbnailUrl: true,
      scene: { select: { storyboard: { select: { ownerId: true } } } },
    },
  });
  if (!row || !studioStoryboardViewerCanView(input.viewer, row.scene.storyboard)) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const stored = input.variant === "thumb" ? row.thumbnailUrl || row.imageUrl : row.imageUrl;
  return streamStoredCustomerMedia({
    stored,
    range: input.range,
    download: input.download,
    filename: "scene",
  });
}

export async function streamStoryboardVoiceMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  storyboardId: string;
  language: string;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const storyboard = await prisma.studioStoryboard.findUnique({
    where: { id: input.storyboardId },
    select: { id: true, ownerId: true },
  });
  if (!storyboard || !studioStoryboardViewerCanView(input.viewer, storyboard)) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const language = input.language.trim().toLowerCase().slice(0, 2) || "nl";
  const voice = await prisma.studioStoryboardVoice.findUnique({
    where: { storyboardId_language: { storyboardId: input.storyboardId, language } },
    select: { audioUrl: true },
  });
  return streamStoredCustomerMedia({
    stored: voice?.audioUrl,
    range: input.range,
    download: input.download,
    filename: "voice",
  });
}

export async function resolveCustomerAssetMediaUrl(ownerId: string, value: string): Promise<string | null> {
  const trimmed = value.trim();
  if (!trimmed.startsWith("/api/studio/")) return null;
  const url = new URL(trimmed, "https://studio.homecheff.eu");
  const character = /^\/api\/studio\/characters\/([^/]+)\/media$/.exec(url.pathname);
  if (character) {
    return resolveCharacterMediaUrl({
      ownerId,
      characterId: decodeURIComponent(character[1] ?? ""),
      kind: url.searchParams.get("kind")?.trim() || "portrait",
      lang: url.searchParams.get("lang"),
      refId: url.searchParams.get("refId"),
    });
  }
  const location = /^\/api\/studio\/locations\/([^/]+)\/media$/.exec(url.pathname);
  if (location) {
    const row = await prisma.studioLocation.findFirst({
      where: { id: decodeURIComponent(location[1] ?? ""), ownerId },
      select: { referenceImageUrl: true },
    });
    return row?.referenceImageUrl ?? null;
  }
  const prop = /^\/api\/studio\/props\/([^/]+)\/media$/.exec(url.pathname);
  if (prop) {
    const row = await prisma.studioProp.findFirst({
      where: { id: decodeURIComponent(prop[1] ?? ""), ownerId },
      select: { referenceImageUrl: true },
    });
    return row?.referenceImageUrl ?? null;
  }
  const scene = /^\/api\/studio\/scene-images\/([^/]+)\/media$/.exec(url.pathname);
  if (scene) {
    const row = await prisma.studioSceneImage.findFirst({
      where: { id: decodeURIComponent(scene[1] ?? ""), scene: { storyboard: { ownerId } } },
      select: { imageUrl: true, thumbnailUrl: true },
    });
    if (!row) return null;
    return url.searchParams.get("variant") === "thumb" ? row.thumbnailUrl || row.imageUrl : row.imageUrl;
  }
  const voice = /^\/api\/studio\/storyboards\/([^/]+)\/voice\/media$/.exec(url.pathname);
  if (voice) {
    const storyboardId = decodeURIComponent(voice[1] ?? "");
    const language = (url.searchParams.get("language") || "nl").trim().toLowerCase().slice(0, 2);
    const row = await prisma.studioStoryboardVoice.findFirst({
      where: { storyboardId, language, storyboard: { ownerId } },
      select: { audioUrl: true },
    });
    return row?.audioUrl ?? null;
  }
  const upload = /^\/api\/studio\/uploads\/([^/]+)\/media$/.exec(url.pathname);
  if (upload) {
    const row = (await listUserLibraryUploads(ownerId)).find(
      (item) => item.id === decodeURIComponent(upload[1] ?? ""),
    );
    if (!row) return null;
    return url.searchParams.get("variant") === "thumb" ? row.thumbnailUrl || row.publicUrl : row.publicUrl;
  }
  const audio = /^\/api\/studio\/audio-library\/([^/]+)\/media$/.exec(url.pathname);
  if (audio) {
    const row = (await listUserAudioLibraryAssets(ownerId)).find(
      (item) => item.id === decodeURIComponent(audio[1] ?? ""),
    );
    return row?.audioUrl ?? null;
  }
  const generated = /^\/api\/studio\/generated-references\/([^/]+)\/media$/.exec(url.pathname);
  if (generated) {
    const generationId = decodeURIComponent(generated[1] ?? "");
    const row = (await listUserGeneratedReferences({ userId: ownerId, limit: 200 })).find(
      (item) => item.generationId === generationId,
    );
    if (!row) return null;
    return url.searchParams.get("variant") === "thumb"
      ? row.thumbnailUrl || row.referenceImageUrl
      : row.referenceImageUrl;
  }
  if (url.pathname === "/api/studio/voice-preview/media") {
    const voiceId = url.searchParams.get("voiceId")?.trim() ?? "";
    const hash = url.searchParams.get("hash")?.trim() ?? "";
    if (!voiceId || !hash) return null;
    return resolvePublicBlobUrlByPathname(voicePreviewBlobPathname(voiceId, hash));
  }
  return null;
}

export async function streamUploadMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  uploadId: string;
  variant?: string | null;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const row = (await listUserLibraryUploads(input.viewer.id)).find((item) => item.id === input.uploadId);
  if (!row) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const stored = input.variant === "thumb" ? row.thumbnailUrl || row.publicUrl : row.publicUrl;
  return streamStoredCustomerMedia({
    stored,
    range: input.range,
    download: input.download,
    filename: row.fileName,
  });
}

export async function streamAudioLibraryMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  assetId: string;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const row = (await listUserAudioLibraryAssets(input.viewer.id)).find((item) => item.id === input.assetId);
  if (!row) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  return streamStoredCustomerMedia({
    stored: row.audioUrl,
    range: input.range,
    download: input.download,
    filename: row.name,
  });
}

export async function streamGeneratedReferenceMedia(input: {
  viewer: Pick<SessionUser, "id" | "role">;
  generationId: string;
  variant?: string | null;
  range?: string | null;
  download?: boolean;
}): Promise<Response> {
  const row = (await listUserGeneratedReferences({ userId: input.viewer.id, limit: 200 })).find(
    (item) => item.generationId === input.generationId,
  );
  if (!row) {
    return Response.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const stored = input.variant === "thumb" ? row.thumbnailUrl || row.referenceImageUrl : row.referenceImageUrl;
  return streamStoredCustomerMedia({
    stored,
    range: input.range,
    download: input.download,
    filename: row.sourceAssetName || "referentie",
  });
}

export async function streamVoicePreviewMedia(input: {
  voiceId: string;
  hash: string;
  range?: string | null;
}): Promise<Response> {
  const stored = await resolvePublicBlobUrlByPathname(voicePreviewBlobPathname(input.voiceId, input.hash));
  return streamStoredCustomerMedia({
    stored,
    range: input.range,
    filename: "preview",
  });
}
