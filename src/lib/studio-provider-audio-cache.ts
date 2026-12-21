import { createHash } from "node:crypto";
import type { StudioProviderAudioCacheEntry } from "@/types/studio-v10-story-planning";
import type { UserAudioLibraryAsset } from "@/types/studio-user-audio-library";

export function buildProviderAudioCacheKey(input: {
  kind: "music" | "sfx" | "voice";
  prompt: string;
  provider: string;
  genre?: string;
  mood?: string;
  sfxCategory?: string;
  durationSeconds?: number;
  instrumental?: boolean;
  ownerId?: string;
  projectId?: string;
}): string {
  const raw = [
    input.kind,
    input.provider,
    input.prompt.trim().toLowerCase(),
    input.genre ?? "",
    input.mood ?? "",
    input.sfxCategory ?? "",
    input.durationSeconds != null ? String(input.durationSeconds) : "",
    input.instrumental == null ? "" : input.instrumental ? "instrumental" : "vocal",
    input.ownerId ?? "",
    input.projectId ?? "",
  ].join("|");
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export function findCachedProviderAudioAsset(
  entries: StudioProviderAudioCacheEntry[],
  key: string
): StudioProviderAudioCacheEntry | null {
  return entries.find((e) => e.providerAssetId === key || e.id === key) ?? null;
}

export function libraryAssetToCacheEntry(asset: UserAudioLibraryAsset, prompt: string): StudioProviderAudioCacheEntry {
  const key = buildProviderAudioCacheKey({
    kind: asset.kind === "music" ? "music" : "sfx",
    prompt,
    provider: "library",
    mood: asset.mood,
    sfxCategory: asset.category,
  });
  return {
    id: asset.id,
    kind: asset.kind === "music" ? "music" : "sfx",
    provider: "library",
    providerAssetId: key,
    audioUrl: asset.audioUrl,
    previewUrl: asset.audioUrl,
    prompt,
    durationSeconds: asset.durationSeconds,
    createdAt: asset.createdAt,
    usageCount: 1,
    lastUsedAt: new Date().toISOString(),
    libraryAssetId: asset.id,
  };
}

export function touchProviderAudioCacheEntry(entry: StudioProviderAudioCacheEntry): StudioProviderAudioCacheEntry {
  return {
    ...entry,
    usageCount: entry.usageCount + 1,
    lastUsedAt: new Date().toISOString(),
  };
}

export function findLibraryCacheMatch(
  assets: UserAudioLibraryAsset[],
  input: {
    kind: "music" | "sfx";
    prompt: string;
    mood?: string;
    category?: string;
    durationSeconds?: number;
    instrumental?: boolean;
  }
): { hit: true; asset: UserAudioLibraryAsset } | { hit: false } {
  const needle = input.prompt.trim().toLowerCase();
  const byName = assets.find((asset) => {
    if (asset.kind !== input.kind || asset.name.trim().toLowerCase() !== needle) return false;
    if (input.durationSeconds != null && Math.abs(asset.durationSeconds - input.durationSeconds) > 1.5) return false;
    return true;
  });
  if (byName) {
    return { hit: true, asset: byName };
  }
  if (input.kind === "sfx" && input.category) {
    const byCat = assets.find((asset) => asset.kind === "sfx" && asset.category === input.category && asset.name.trim().toLowerCase() === needle);
    if (byCat) {
      return { hit: true, asset: byCat };
    }
  }
  return { hit: false };
}
