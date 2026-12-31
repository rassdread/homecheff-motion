/**
 * Studio 2 library selection. References only: choosing an asset does not copy it.
 * The shared CC0 music catalog stays out of this list until its own phase.
 */

import type { SemanticInputRole } from "@/lib/motion-preset-input-config";

export const LIBRARY_CATEGORY_IDS = [
  "personages",
  "media",
  "audio",
  "plaatsen",
  "merk",
  "presets",
] as const;

export type LibraryCategoryId = (typeof LIBRARY_CATEGORY_IDS)[number];

export type LibraryItemKind =
  | "character"
  | "image"
  | "video"
  | "audio"
  | "location"
  | "world"
  | "prop"
  | "brand"
  | "preset";

/** Preset roles plus the frame roles the home composer must keep apart. */
export type StudioAssetRole =
  | SemanticInputRole
  | "START_FRAME"
  | "INTERMEDIATE_FRAME"
  | "END_FRAME";

export type LibraryItem = {
  key: string;
  kind: LibraryItemKind;
  id: string;
  name: string;
  previewUrl: string | null;
  categoryId: LibraryCategoryId;
  mimeType?: string | null;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  usageCount?: number;
  subtitle?: string;
  downloadUrl?: string | null;
};

export type LibraryPick = {
  slotId: string;
  role: StudioAssetRole;
  item: LibraryItem;
};

export const STUDIO_HOME_PROMPT_KEY = "hc-studio-home-prompt";

export function homePromptStorageKey(sessionId?: string | null): string {
  const session = sessionId?.trim()
    || (typeof window === "undefined" ? "server" : window.sessionStorage.getItem("hc-studio-production-session") || "pending");
  return `${STUDIO_HOME_PROMPT_KEY}:session:${session}`;
}
export const STUDIO_HOME_PICKS_KEY = "hc-studio-home-picks";

export const LIBRARY_CATEGORIES: { id: LibraryCategoryId; nl: string; en: string }[] = [
  { id: "personages", nl: "Mijn personages", en: "My characters" },
  { id: "media", nl: "Mijn media", en: "My media" },
  { id: "audio", nl: "Mijn stemmen en muziek", en: "My voices and music" },
  { id: "plaatsen", nl: "Locaties en objecten", en: "Places and objects" },
  { id: "merk", nl: "Mijn merk", en: "My brand" },
  { id: "presets", nl: "Ervaringen", en: "Experiences" },
];

const FRAME_ROLES: StudioAssetRole[] = ["START_FRAME", "INTERMEDIATE_FRAME", "END_FRAME"];

export function isLibraryCategoryId(value: string): value is LibraryCategoryId {
  return (LIBRARY_CATEGORY_IDS as readonly string[]).includes(value);
}

export function libraryItemKey(kind: LibraryItemKind, id: string): string {
  return `${kind}:${id}`;
}

/** One stored record lands in one category. Uploaded audio is sound, not a second media card. */
export function categoryForLibraryAsset(input: {
  family: string;
  mimeType?: string | null;
}): LibraryCategoryId | null {
  const mime = input.mimeType ?? "";
  if (input.family === "music" || input.family === "voice" || input.family === "sfx") return "audio";
  if (input.family === "upload" && mime.startsWith("audio/")) return "audio";
  if (input.family === "image" || input.family === "video" || input.family === "upload") return "media";
  if (input.family === "location" || input.family === "prop" || input.family === "world") return "plaatsen";
  if (input.family === "brand") return "merk";
  if (input.family === "character") return "personages";
  if (input.family === "prompt_preset") return "presets";
  return null;
}

export function kindForLibraryAsset(input: { family: string; mimeType?: string | null }): LibraryItemKind | null {
  const category = categoryForLibraryAsset(input);
  if (!category) return null;
  if (input.family === "video" || (input.family === "upload" && input.mimeType?.startsWith("video/"))) return "video";
  if (category === "audio") return "audio";
  if (input.family === "location") return "location";
  if (input.family === "world") return "world";
  if (input.family === "prop") return "prop";
  if (input.family === "brand") return "brand";
  if (input.family === "character") return "character";
  if (input.family === "prompt_preset") return "preset";
  return "image";
}

export function itemFitsRole(item: LibraryItem, role: StudioAssetRole): boolean {
  if (FRAME_ROLES.includes(role)) return item.kind === "image" || item.kind === "video";
  switch (role) {
    case "PRIMARY_CHARACTER":
    case "SECONDARY_CHARACTER":
    case "IDENTITY_REFERENCE":
    case "BODY_REFERENCE":
      return item.kind === "character" || item.kind === "image";
    case "CLOTHING_REFERENCE":
      return item.kind === "image";
    case "ENVIRONMENT_REFERENCE":
      return item.kind === "location" || item.kind === "world" || item.kind === "image";
    case "PRODUCT_REFERENCE":
      return item.kind === "prop" || item.kind === "image";
    case "LOGO_REFERENCE":
    case "BRAND_REFERENCE":
      return item.kind === "brand" || item.kind === "image";
    case "VOICE_REFERENCE":
    case "MUSIC_REFERENCE":
      return item.kind === "audio";
    case "REFERENCE_ONLY":
      return item.kind === "image" || item.kind === "video" || item.kind === "audio";
    default:
      return false;
  }
}

/** Assigning a place never overwrites the person, the product, or another frame. */
export function assignLibraryPick(picks: LibraryPick[], pick: LibraryPick): LibraryPick[] | null {
  if (!itemFitsRole(pick.item, pick.role)) return null;
  const without = picks.filter((row) => row.slotId !== pick.slotId);
  return [...without, pick];
}

export function removeLibraryPick(picks: LibraryPick[], slotId: string): LibraryPick[] {
  return picks.filter((row) => row.slotId !== slotId);
}

export function pickForSlot(picks: LibraryPick[], slotId: string): LibraryPick | null {
  return picks.find((row) => row.slotId === slotId) ?? null;
}

/** Selection keeps the existing id. It does not allocate a new asset id. */
export function selectionReference(pick: LibraryPick): { kind: LibraryItemKind; id: string; role: StudioAssetRole } {
  return { kind: pick.item.kind, id: pick.item.id, role: pick.role };
}

export function isPersistedLibraryId(id: string): boolean {
  return id.trim().length > 0 && !id.startsWith("local:");
}

export function pageWindow(total: number, offset: number, limit: number): { offset: number; limit: number; hasMore: boolean } {
  const size = Math.max(1, Math.min(40, limit));
  const start = Math.max(0, offset);
  return { offset: start, limit: size, hasMore: start + size < total };
}

/** Server favorites exist for these kinds. Locations stay in their own records. */
export function favoriteTarget(item: LibraryItem): { targetKind: string; targetId: string } | null {
  if (!isPersistedLibraryId(item.id)) return null;
  if (item.kind === "character") return { targetKind: "character", targetId: item.id };
  if (item.kind === "brand") return { targetKind: "brand_kit", targetId: item.id };
  if (item.kind === "preset") return { targetKind: "prompt_preset", targetId: item.id };
  if (item.kind === "image" || item.kind === "video" || item.kind === "audio") {
    return { targetKind: "asset", targetId: item.id };
  }
  return null;
}
