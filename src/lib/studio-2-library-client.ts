"use client";

import { getAllMotionActionPresets } from "@/lib/motion-action-presets";
import {
  categoryForLibraryAsset,
  kindForLibraryAsset,
  libraryItemKey,
  type LibraryCategoryId,
  type LibraryItem,
} from "@/lib/studio-2-library";
import { customerCharacterMediaUrl } from "@/lib/studio-media-classification";

export type LibraryCollection = { id: string; name: string; assetIds: string[] };

export type LibraryCatalog = {
  items: LibraryItem[];
  counts: Record<LibraryCategoryId, number>;
  favorites: LibraryItem[];
  collections: LibraryCollection[];
  recent: LibraryItem[];
  unauthorized: boolean;
};

type AssetRow = {
  id: string;
  family: string;
  title: string;
  previewUrl: string | null;
  downloadUrl: string | null;
  mimeType: string | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  usageCount: number;
  category: string;
  createdAt?: string;
  updatedAt?: string;
};

function datedSubtitle(parts: Array<string | undefined>): string | undefined {
  const text = parts.filter(Boolean).join(" · ");
  return text || undefined;
}

function shortDate(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleDateString("nl-NL");
}

const EMPTY_COUNTS: Record<LibraryCategoryId, number> = {
  personages: 0,
  media: 0,
  audio: 0,
  plaatsen: 0,
  merk: 0,
  presets: 0,
};

async function readJson(url: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const response = await fetch(url, { cache: "no-store" });
  const body = response.ok ? ((await response.json()) as Record<string, unknown>) : null;
  return { status: response.status, body };
}

function namedItem(input: {
  kind: LibraryItem["kind"];
  id: string;
  name: string;
  previewUrl?: string | null;
  categoryId: LibraryCategoryId;
  subtitle?: string;
}): LibraryItem {
  return {
    key: libraryItemKey(input.kind, input.id),
    kind: input.kind,
    id: input.id,
    name: input.name,
    previewUrl: input.previewUrl || null,
    categoryId: input.categoryId,
    subtitle: input.subtitle,
  };
}

function fromAsset(row: AssetRow): LibraryItem | null {
  const categoryId = categoryForLibraryAsset(row);
  const kind = kindForLibraryAsset(row);
  if (!categoryId || !kind) return null;
  return {
    key: libraryItemKey(kind, row.id),
    kind,
    id: row.id,
    name: row.title || "Bestand",
    previewUrl: row.previewUrl || (kind === "image" || kind === "video" ? `/api/studio/library/media/${encodeURIComponent(row.id)}` : null),
    downloadUrl: row.downloadUrl,
    categoryId,
    mimeType: row.mimeType,
    durationSeconds: row.durationSeconds,
    width: row.width,
    height: row.height,
    usageCount: row.usageCount,
    subtitle: datedSubtitle([row.category || undefined, shortDate(row.updatedAt || row.createdAt)]),
  };
}

export async function loadLibraryCatalog(): Promise<LibraryCatalog> {
  const [characters, locations, worlds, props, brands, assets, favorites, collections, presets, productions] = await Promise.all([
    readJson("/api/studio/characters?scope=usable"),
    readJson("/api/studio/locations"),
    readJson("/api/studio/worlds"),
    readJson("/api/studio/props"),
    readJson("/api/studio/library/brand-kits"),
    readJson("/api/studio/library/assets?limit=200"),
    readJson("/api/studio/library/favorites"),
    readJson("/api/studio/library/collections"),
    readJson("/api/studio/library/prompt-presets"),
    readJson("/api/studio/creative-production"),
  ]);

  if (characters.status === 401) {
    return { items: [], counts: EMPTY_COUNTS, favorites: [], collections: [], recent: [], unauthorized: true };
  }

  const items: LibraryItem[] = [];
  const rows = (list: unknown) => (Array.isArray(list) ? list : []) as Record<string, unknown>[];
  const asText = (value: unknown) => (typeof value === "string" ? value : "");

  for (const row of rows(characters.body?.characters)) {
    items.push(namedItem({
      kind: "character",
      id: asText(row.id),
      name: asText(row.name) || "Personage",
      previewUrl: asText(row.id) ? customerCharacterMediaUrl({ characterId: asText(row.id), kind: "portrait" }) : asText(row.referenceImageUrl),
      categoryId: "personages",
      subtitle: datedSubtitle([
        asText(row.role) || "Personage",
        asText(row.name).includes("Realistisch") ? "Goedgekeurde realistische uitvoering" : "",
        asText(row.referenceImageUrl) ? "" : "Portret ontbreekt",
        shortDate(row.updatedAt),
      ]),
    }));
  }
  for (const row of rows(locations.body?.locations)) {
    items.push(namedItem({
      kind: "location",
      id: asText(row.id),
      name: asText(row.name) || "Locatie",
      previewUrl: asText(row.referenceImageUrl),
      categoryId: "plaatsen",
      subtitle: "Locatie",
    }));
  }
  for (const row of rows(worlds.body?.worlds)) {
    items.push(namedItem({
      kind: "world",
      id: asText(row.id),
      name: asText(row.name) || "Wereld",
      categoryId: "plaatsen",
      subtitle: "Wereld",
    }));
  }
  for (const row of rows(props.body?.props)) {
    items.push(namedItem({
      kind: "prop",
      id: asText(row.id),
      name: asText(row.name) || "Object",
      previewUrl: asText(row.referenceImageUrl),
      categoryId: "plaatsen",
      subtitle: "Object",
    }));
  }
  for (const row of rows(brands.body?.brandKits)) {
    const kit = row.kit && typeof row.kit === "object" ? (row.kit as { logoUrl?: string }) : {};
    items.push(namedItem({
      kind: "brand",
      id: asText(row.id),
      name: asText(row.name) || "Merk",
      previewUrl: kit.logoUrl ?? null,
      categoryId: "merk",
    }));
  }
  for (const row of rows(assets.body?.assets)) {
    const family = asText((row as { family?: unknown }).family);
    if (family === "character" || family === "prompt_preset") continue;
    const mapped = fromAsset(row as unknown as AssetRow);
    if (mapped) items.push(mapped);
  }
  for (const preset of getAllMotionActionPresets()) {
    items.push(namedItem({
      kind: "preset",
      id: preset.id,
      name: preset.id === "red_carpet_moment" ? "Rode loper" : preset.id === "score_goal" ? "Zelf scoren" : preset.title,
      categoryId: "presets",
      subtitle: preset.category,
    }));
  }
  for (const row of rows(presets.body?.presets)) {
    items.push(namedItem({
      kind: "preset",
      id: asText(row.id),
      name: asText(row.name) || "Preset",
      categoryId: "presets",
      subtitle: "Mijn preset",
    }));
  }
  for (const row of rows(productions.body?.projects)) {
    const poster = asText(row.posterUrl) || asText(row.previewUrl);
    const video = asText(row.videoUrl);
    if (!video) continue;
    items.push({
      key: libraryItemKey("video", asText(row.id)),
      kind: "video",
      id: asText(row.id),
      name: asText(row.title) || "Productie",
      previewUrl: poster || video,
      downloadUrl: asText(row.downloadUrl) || video,
      categoryId: "media",
      subtitle: "Afgeronde productie",
    });
  }

  const familyTotals = await Promise.all(
    ["image", "video", "upload", "music", "voice", "sfx", "location", "prop", "world", "brand"].map(async (family) => {
      const page = await readJson(`/api/studio/library/assets?family=${encodeURIComponent(family)}&limit=1`);
      return [family, typeof page.body?.total === "number" ? page.body.total : 0] as const;
    })
  );
  const totalOf = (family: string) => familyTotals.find((row) => row[0] === family)?.[1] ?? 0;
  const counts = { ...EMPTY_COUNTS };
  counts.personages = items.filter((item) => item.categoryId === "personages").length;
  counts.media = totalOf("image") + totalOf("video") + totalOf("upload") + items.filter((item) => item.subtitle === "Afgeronde productie").length;
  counts.audio = totalOf("music") + totalOf("voice") + totalOf("sfx");
  counts.plaatsen =
    items.filter((item) => item.kind === "location" || item.kind === "world" || item.kind === "prop").length +
    totalOf("location") + totalOf("prop") + totalOf("world");
  counts.merk = items.filter((item) => item.kind === "brand").length + totalOf("brand");
  counts.presets = items.filter((item) => item.categoryId === "presets").length;

  const favoriteRows = rows(favorites.body?.favorites);
  const favoriteKeys = new Set(favoriteRows.map((row) => `${asText(row.targetKind)}:${asText(row.targetId)}`));
  const favoritesResolved = items.filter((item) => {
    const kinds = item.kind === "character" ? ["character"] : item.kind === "brand" ? ["brand_kit"] : item.kind === "preset" ? ["prompt_preset"] : ["asset", "music", "voice"];
    return kinds.some((kind) => favoriteKeys.has(`${kind}:${item.id}`));
  });

  const recent = items
    .filter((item) => (item.usageCount ?? 0) > 0)
    .sort((a, b) => (b.usageCount ?? 0) - (a.usageCount ?? 0))
    .slice(0, 8);

  return {
    items,
    counts,
    favorites: favoritesResolved,
    collections: rows(collections.body?.collections).map((row) => ({
      id: asText(row.id),
      name: asText(row.name) || "Collectie",
      assetIds: Array.isArray(row.assetIds) ? row.assetIds.filter((id): id is string => typeof id === "string") : [],
    })),
    recent,
    unauthorized: false,
  };
}

export async function searchLibrary(query: string, items: LibraryItem[]): Promise<LibraryItem[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const local = items.filter((item) => item.kind !== "image" && item.kind !== "video" && item.kind !== "audio" && (
    item.name.toLowerCase().includes(q) || (item.subtitle ?? "").toLowerCase().includes(q)
  ));
  const remote = await readJson(`/api/studio/library/search?q=${encodeURIComponent(query)}&limit=200`);
  const remoteItems = (Array.isArray(remote.body?.assets) ? remote.body.assets : [])
    .map((row) => fromAsset(row as AssetRow))
    .filter((row): row is LibraryItem => Boolean(row));
  const seen = new Set<string>();
  return [...remoteItems, ...local].filter((item) => {
    if (seen.has(item.key)) return false;
    seen.add(item.key);
    return true;
  });
}
