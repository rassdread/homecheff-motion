/**
 * Shared public blob storage is used by Marketplace, Growth and Studio.
 * A file is never orphaned when another HomeCheff platform still references it.
 * Future revocation must call this guard before deleting a public object.
 */

export const MARKETPLACE_PUBLIC_MEDIA_PREFIXES = [
  "uploads/",
  "videos/",
  "recipe-photos/",
  "profile-photos/",
  "garden-photos/",
  "workplace-photos/",
  "products/",
  "marketplace/",
  "marketplace-video/",
  "affiliate-media/",
  "avatars/",
  "delivery-",
  "growth/",
  "music/",
] as const;

export type CrossPlatformMediaReference = {
  marketplaceHits: number;
  growthHits: number;
  studioHits: number;
};

export type PublicMediaRevocationDecision = {
  allowed: boolean;
  reason:
    | "marketplace_reference"
    | "growth_reference"
    | "studio_reference"
    | "marketplace_public_prefix"
    | "missing_cross_platform_audit"
    | "unreferenced_studio_candidate";
};

export function blobPathnameFromUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!url.hostname.toLowerCase().endsWith(".blob.vercel-storage.com")) return null;
    return decodeURIComponent(url.pathname.replace(/^\//, ""));
  } catch {
    return null;
  }
}

export function isMarketplacePublicMediaPath(pathname: string): boolean {
  const normalized = pathname.replace(/^\//, "");
  return MARKETPLACE_PUBLIC_MEDIA_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function hasCrossPlatformMediaReference(refs: CrossPlatformMediaReference): boolean {
  return refs.marketplaceHits > 0 || refs.growthHits > 0 || refs.studioHits > 0;
}

export function decidePublicMediaRevocation(input: {
  pathname: string;
  refs: CrossPlatformMediaReference;
  crossPlatformAuditCompleted: boolean;
}): PublicMediaRevocationDecision {
  if (!input.crossPlatformAuditCompleted) {
    return { allowed: false, reason: "missing_cross_platform_audit" };
  }
  if (input.refs.marketplaceHits > 0) {
    return { allowed: false, reason: "marketplace_reference" };
  }
  if (input.refs.growthHits > 0) {
    return { allowed: false, reason: "growth_reference" };
  }
  if (input.refs.studioHits > 0) {
    return { allowed: false, reason: "studio_reference" };
  }
  if (isMarketplacePublicMediaPath(input.pathname)) {
    return { allowed: false, reason: "marketplace_public_prefix" };
  }
  return { allowed: true, reason: "unreferenced_studio_candidate" };
}

export function assertPublicMediaRevocationSafe(input: {
  pathname: string;
  refs: CrossPlatformMediaReference;
  crossPlatformAuditCompleted: boolean;
}): void {
  const decision = decidePublicMediaRevocation(input);
  if (!decision.allowed) {
    throw new Error(`public_media_revocation_blocked:${decision.reason}`);
  }
}

export function canStudioDeleteBlobUrl(url: string): boolean {
  const pathname = blobPathnameFromUrl(url);
  if (!pathname) return false;
  return !isMarketplacePublicMediaPath(pathname);
}
