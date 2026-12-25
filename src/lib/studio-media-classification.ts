/**
 * Classify Studio media URLs. Unknown media is not treated as public.
 */

export type MediaClass =
  | "public_website_asset"
  | "public_marketing_media"
  | "private_user_media"
  | "internal_production_asset"
  | "unknown";

export function isBlobStorageUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export function isPrivateBlobUrl(value: string): boolean {
  try {
    return new URL(value).hostname.toLowerCase().includes(".private.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export function classifyMediaUrl(value: string | null | undefined): MediaClass {
  if (!value) return "unknown";
  if (value.startsWith("/") && !value.startsWith("//")) return "public_website_asset";
  if (!/^https:\/\//i.test(value)) return "unknown";
  if (isBlobStorageUrl(value)) return "private_user_media";
  return "unknown";
}

export type CustomerOwnedMediaKind =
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
  | "live-motion";

export function customerOwnedMediaUrl(input: {
  projectId: string;
  kind: CustomerOwnedMediaKind;
  id: string;
}): string {
  const params = new URLSearchParams({
    projectId: input.projectId,
    kind: input.kind,
    id: input.id,
  });
  return `/api/studio/owned-media?${params.toString()}`;
}

export function ownedMediaReplacements(project: {
  id: string;
  instantPreviousFinalVideoUrl?: string | null;
  instantCleanFinalVideoUrl?: string | null;
  images?: Array<{ id: string; previewUrl?: string | null }>;
  transitions?: Array<{ id: string; outputVideoUrl?: string | null }>;
  exports?: Array<{ id: string; outputVideoUrl?: string | null }>;
  languageExports?: Array<{ id: string; outputVideoUrl?: string | null; sourceFinalVideoUrl?: string | null; sourceCleanVideoUrl?: string | null }>;
  renderVersions?: Array<{ id: string; renderVersionNumber: number; finalVideoUrl?: string | null; cleanVideoUrl?: string | null }>;
}): Map<string, string> {
  const map = new Map<string, string>();
  const add = (url: string | null | undefined, kind: Parameters<typeof customerOwnedMediaUrl>[0]["kind"], id: string) => {
    const value = url?.trim() ?? "";
    if (value.startsWith("https://") && isBlobStorageUrl(value)) {
      map.set(value, customerOwnedMediaUrl({ projectId: project.id, kind, id }));
    }
  };
  for (const image of project.images ?? []) add(image.previewUrl, "image", image.id);
  for (const transition of project.transitions ?? []) add(transition.outputVideoUrl, "transition", transition.id);
  for (const item of project.exports ?? []) add(item.outputVideoUrl, "export", item.id);
  for (const item of project.languageExports ?? []) {
    add(item.outputVideoUrl, "language", item.id);
    add(item.sourceFinalVideoUrl, "language", item.id);
    add(item.sourceCleanVideoUrl, "language", item.id);
  }
  for (const version of project.renderVersions ?? []) {
    add(version.finalVideoUrl, "render", String(version.renderVersionNumber));
    add(version.cleanVideoUrl, "render-clean", String(version.renderVersionNumber));
  }
  add(project.instantPreviousFinalVideoUrl, "previous", project.id);
  add(project.instantCleanFinalVideoUrl, "clean", project.id);
  return map;
}

export function customerLibraryMediaUrl(assetId: string): string {
  return `/api/studio/library/media/${encodeURIComponent(assetId)}`;
}

export type CustomerCharacterMediaKind =
  | "portrait"
  | "mouth-closed"
  | "mouth-small"
  | "mouth-medium"
  | "mouth-wide"
  | "voice-ref"
  | "reference"
  | "look";

export function customerCharacterMediaUrl(input: {
  characterId: string;
  kind: CustomerCharacterMediaKind;
  lang?: string;
  refId?: string;
}): string {
  const params = new URLSearchParams({ kind: input.kind });
  if (input.kind === "voice-ref" && input.lang) params.set("lang", input.lang);
  if ((input.kind === "reference" || input.kind === "look") && input.refId) {
    params.set("refId", input.refId);
  }
  return `/api/studio/characters/${encodeURIComponent(input.characterId)}/media?${params.toString()}`;
}

export function customerUploadMediaUrl(uploadId: string, variant: "image" | "thumb" = "image"): string {
  const params = new URLSearchParams({ variant });
  return `/api/studio/uploads/${encodeURIComponent(uploadId)}/media?${params.toString()}`;
}

export function customerAudioLibraryMediaUrl(assetId: string): string {
  return `/api/studio/audio-library/${encodeURIComponent(assetId)}/media`;
}

export function customerGeneratedReferenceMediaUrl(
  generationId: string,
  variant: "image" | "thumb" = "image",
): string {
  const params = new URLSearchParams({ variant });
  return `/api/studio/generated-references/${encodeURIComponent(generationId)}/media?${params.toString()}`;
}

export function customerVoicePreviewMediaUrl(voiceId: string, textHash: string): string {
  const params = new URLSearchParams({ voiceId, hash: textHash });
  return `/api/studio/voice-preview/media?${params.toString()}`;
}

export function customerVoicePreviewMediaUrlFromStored(stored: string | null | undefined): string | null {
  const value = stored?.trim() ?? "";
  if (!value || !isBlobStorageUrl(value)) return stored ?? null;
  try {
    const path = decodeURIComponent(new URL(value).pathname);
    const match = /\/studio\/voice-previews\/([^/]+)\/([^/]+)\.mp3$/i.exec(path);
    if (!match?.[1] || !match[2]) return null;
    return customerVoicePreviewMediaUrl(match[1], match[2].replace(/\.mp3$/i, ""));
  } catch {
    return null;
  }
}

export function customerLocationMediaUrl(locationId: string): string {
  return `/api/studio/locations/${encodeURIComponent(locationId)}/media`;
}

export function customerPropMediaUrl(propId: string): string {
  return `/api/studio/props/${encodeURIComponent(propId)}/media`;
}

export function customerSceneImageMediaUrl(imageId: string, variant: "image" | "thumb" = "image"): string {
  const params = new URLSearchParams({ variant });
  return `/api/studio/scene-images/${encodeURIComponent(imageId)}/media?${params.toString()}`;
}

export function customerStoryboardVoiceMediaUrl(storyboardId: string, language: string): string {
  const params = new URLSearchParams({ language });
  return `/api/studio/storyboards/${encodeURIComponent(storyboardId)}/voice/media?${params.toString()}`;
}

export function customerFacingStoredUrl(stored: string | null | undefined, replacement: string): string | null {
  const value = stored?.trim() ?? "";
  if (!value) return stored ?? null;
  if (isBlobStorageUrl(value)) return replacement;
  return value;
}

export function isCustomerMediaPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith("/api/studio/")) return false;
  try {
    const url = new URL(trimmed, "https://studio.homecheff.eu");
    const path = url.pathname;
    return (
      path === "/api/studio/owned-media" ||
      path.startsWith("/api/studio/library/media/") ||
      path === "/api/studio/creative-production/media" ||
      path === "/api/studio/private-media" ||
      path === "/api/studio/voice-preview/media" ||
      /^\/api\/studio\/characters\/[^/]+\/media$/.test(path) ||
      /^\/api\/studio\/characters\/[^/]+\/voice-preview\/media$/.test(path) ||
      /^\/api\/studio\/locations\/[^/]+\/media$/.test(path) ||
      /^\/api\/studio\/props\/[^/]+\/media$/.test(path) ||
      /^\/api\/studio\/scene-images\/[^/]+\/media$/.test(path) ||
      /^\/api\/studio\/storyboards\/[^/]+\/voice\/media$/.test(path) ||
      /^\/api\/studio\/uploads\/[^/]+\/media$/.test(path) ||
      /^\/api\/studio\/audio-library\/[^/]+\/media$/.test(path) ||
      /^\/api\/studio\/generated-references\/[^/]+\/media$/.test(path)
    );
  } catch {
    return false;
  }
}

export function isStoredStudioMediaUrl(value: string): boolean {
  return isBlobStorageUrl(value);
}

export function sanitizeCustomerMediaPayload(value: unknown, replacements: Map<string, string>): unknown {
  return replaceKnownBlobUrls(value, replacements);
}

const EMBEDDED_BLOB_URL = /https:\/\/[^\s"'\\]+blob\.vercel-storage\.com\/[^\s"'\\]*/gi;

export function replaceKnownBlobUrls(value: unknown, replacements: Map<string, string>): unknown {
  if (typeof value === "string") {
    if (replacements.has(value)) return replacements.get(value);
    if (isBlobStorageUrl(value)) return null;
    if (/blob\.vercel-storage\.com/i.test(value)) {
      return value.replace(EMBEDDED_BLOB_URL, (url) => replacements.get(url) ?? "");
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => replaceKnownBlobUrls(item, replacements));
  if (value && typeof value === "object") {
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      next[key] = replaceKnownBlobUrls(item, replacements);
    }
    return next;
  }
  return value;
}

export function isSafeRemoteMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
    if (host === "metadata.google.internal") return false;
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (ipv4) {
      const parts = ipv4.slice(1).map(Number);
      if (parts.some((part) => part > 255)) return false;
      if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return false;
      if (parts[0] === 169 && parts[1] === 254) return false;
      if (parts[0] === 192 && parts[1] === 168) return false;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
    }
    if (host.includes(":")) return false;
    return true;
  } catch {
    return false;
  }
}
