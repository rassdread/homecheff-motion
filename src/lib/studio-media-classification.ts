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
  | "transition-first";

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

export function isCustomerMediaPath(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.startsWith("/api/studio/owned-media?") ||
    trimmed.startsWith("/api/studio/library/media/") ||
    trimmed.startsWith("/api/studio/creative-production/media?") ||
    trimmed.startsWith("/api/studio/private-media?")
  );
}

export function sanitizeCustomerMediaPayload(value: unknown, replacements: Map<string, string>): unknown {
  return replaceKnownBlobUrls(value, replacements);
}

export function replaceKnownBlobUrls(value: unknown, replacements: Map<string, string>): unknown {
  if (typeof value === "string") {
    if (replacements.has(value)) return replacements.get(value);
    if (isBlobStorageUrl(value)) return null;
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
