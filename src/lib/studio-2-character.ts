/**
 * Studio 2 character presentation over the existing StudioCharacter record.
 * Preferences stay in the current fields. A generated scene is not an identity source.
 */

import { join, resolve } from "node:path";

export const CHARACTER_VOICE_CHOICES = [
  { id: "warm_narrator", nl: "Vriendelijk", en: "Friendly" },
  { id: "documentary", nl: "Rustig", en: "Calm" },
  { id: "premium_brand", nl: "Zakelijk", en: "Businesslike" },
  { id: "commercial", nl: "Enthousiast", en: "Enthusiastic" },
  { id: "inspirational_founder", nl: "Zelfverzekerd", en: "Confident" },
  { id: "educational", nl: "Nieuwsgierig", en: "Curious" },
] as const;

export type CharacterReadinessInput = {
  referenceImageUrl: string;
  voiceEnabled: boolean;
  voiceProfile: string;
  mouthClosedAssetUrl: string;
  mouthSmallAssetUrl: string;
  mouthMediumAssetUrl: string;
  mouthWideAssetUrl: string;
};

/** Customer-facing states that match stored data. Metadata alone is not animation approval. */
export function characterReadiness(input: CharacterReadinessInput): string[] {
  const states: string[] = [];
  if (input.referenceImageUrl.trim()) states.push("Geschikt voor afbeeldingen");
  if (input.voiceEnabled && input.voiceProfile.trim()) states.push("Stem ingesteld");
  const mouths = [
    input.mouthClosedAssetUrl,
    input.mouthSmallAssetUrl,
    input.mouthMediumAssetUrl,
    input.mouthWideAssetUrl,
  ].filter((url) => url.trim()).length;
  if (mouths === 4) states.push("Mondvormen aanwezig");
  else states.push("Aanvullende voorbereiding beschikbaar");
  return states;
}

export function characterReadyForImages(input: CharacterReadinessInput): boolean {
  return input.referenceImageUrl.trim().length > 0;
}

const PRONUNCIATION_LINE = /^uitspraak:\s*(.+?)\s*=\s*(.+)$/i;

/** The written line stays intact. Only the spoken side is a performance hint. */
export function pronunciationNote(written: string, spoken: string): string {
  return `uitspraak: ${written.trim()} = ${spoken.trim()}`;
}

export function readPronunciation(notes: string): { written: string; spoken: string } | null {
  for (const line of notes.split("\n")) {
    const match = line.trim().match(PRONUNCIATION_LINE);
    if (match?.[1] && match[2]) return { written: match[1].trim(), spoken: match[2].trim() };
  }
  return null;
}

export function pronunciationPairs(notes: string): Array<{ spoken: string; audible: string }> {
  const row = readPronunciation(notes);
  if (!row) return [];
  return [{ spoken: row.written, audible: row.spoken }];
}

export function referenceNoteWithExtra(notes: string, extraUrl: string): string {
  const kept = notes
    .split("\n")
    .filter((line) => !line.trim().toLowerCase().startsWith("extra-foto:"))
    .join("\n")
    .trim();
  const extra = extraUrl.trim() ? `extra-foto: ${extraUrl.trim()}` : "";
  return [extra, kept].filter(Boolean).join("\n");
}

export function readExtraReference(notes: string): string {
  const line = notes.split("\n").find((row) => row.trim().toLowerCase().startsWith("extra-foto:"));
  return line?.slice(line.indexOf(":") + 1).trim() ?? "";
}

/** Local public files only. Remote hosts and path escapes are refused. */
export function localPublicPortraitPath(referenceImageUrl: string, publicRoot: string): string | null {
  const trimmed = referenceImageUrl.trim();
  let relative = "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    relative = decodeURIComponent(trimmed.split(/[?#]/, 1)[0] ?? "");
  } else {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") return null;
    relative = decodeURIComponent(url.pathname);
  }
  if (!relative.startsWith("/") || relative.includes("\0")) return null;
  const parts = relative.split("/").filter(Boolean);
  if (parts.some((part) => part === "..")) return null;
  const root = resolve(publicRoot);
  const file = resolve(join(root, ...parts));
  if (file !== root && !file.startsWith(`${root}/`)) return null;
  return file;
}

const LOOKS_MARKER = "[identity:looks]";
const REFS_MARKER = "[identity:refs]";

export type StoredLook = {
  id: string;
  name: string;
  clothing: string;
  hair: string;
  accessories: string;
  isDefault: boolean;
  imageUrl?: string;
  status?: "candidate" | "approved" | "archived";
  costUsd?: number;
  sourceCharacterId?: string;
  assetId?: string;
  style?: string;
  createdAt?: string;
  origin?: string;
};

export type StoredReferenceRole =
  | "face"
  | "body"
  | "hair"
  | "facial-hair"
  | "clothing"
  | "outfit"
  | "accessories"
  | "pose"
  | "location"
  | "style"
  | "expression";

export type StoredReference = {
  id: string;
  role: StoredReferenceRole;
  imageUrl: string;
  storageKey: string;
  label: string;
  uploadedAt: string;
  status: "active" | "archived";
};

type ReferenceBundle = {
  version: 1;
  primarySetAt: string | null;
  supporting: StoredReference[];
  archive: unknown[];
};

/** A saved look lives on the character record. A video-only change is not written here. */
export function parseCharacterLooks(memory: string): { text: string; looks: StoredLook[] } {
  const trimmed = memory.trim();
  const index = trimmed.indexOf(LOOKS_MARKER);
  if (index === -1) return { text: trimmed, looks: [] };
  const text = trimmed.slice(0, index).trim();
  try {
    const parsed = JSON.parse(trimmed.slice(index + LOOKS_MARKER.length).trim()) as { looks?: StoredLook[] };
    const looks = Array.isArray(parsed.looks) ? parsed.looks.filter(isLook) : [];
    return { text, looks };
  } catch {
    return { text, looks: [] };
  }
}

function isLook(value: unknown): value is StoredLook {
  if (!value || typeof value !== "object") return false;
  const row = value as StoredLook;
  return typeof row.id === "string" && typeof row.name === "string" && typeof row.clothing === "string";
}

export function serializeCharacterLooks(text: string, looks: StoredLook[]): string {
  if (looks.length === 0) return text.trim();
  return [text.trim(), LOOKS_MARKER, JSON.stringify({ looks })].filter(Boolean).join("\n");
}

export function upsertCharacterLook(memory: string, look: StoredLook): string {
  const current = parseCharacterLooks(memory);
  const looks = current.looks.filter((row) => row.id !== look.id && row.name !== look.name);
  const next = look.isDefault ? looks.map((row) => ({ ...row, isDefault: false })) : looks;
  next.push({ ...look, hair: look.hair ?? "", accessories: look.accessories ?? "" });
  return serializeCharacterLooks(current.text, next);
}

export function defaultLook(memory: string): StoredLook | null {
  return parseCharacterLooks(memory).looks.find((look) => look.isDefault) ?? null;
}

function parseReferenceBundle(notes: string): { human: string; bundle: ReferenceBundle } {
  const trimmed = notes.trim();
  const index = trimmed.indexOf(REFS_MARKER);
  if (index === -1) {
    return { human: trimmed, bundle: { version: 1, primarySetAt: null, supporting: [], archive: [] } };
  }
  const human = trimmed.slice(0, index).trim();
  try {
    const parsed = JSON.parse(trimmed.slice(index + REFS_MARKER.length).trim()) as Partial<ReferenceBundle>;
    return {
      human,
      bundle: {
        version: 1,
        primarySetAt: typeof parsed.primarySetAt === "string" ? parsed.primarySetAt : null,
        supporting: Array.isArray(parsed.supporting) ? parsed.supporting.filter(isReference) : [],
        archive: Array.isArray(parsed.archive) ? parsed.archive : [],
      },
    };
  } catch {
    return { human, bundle: { version: 1, primarySetAt: null, supporting: [], archive: [] } };
  }
}

function isReference(value: unknown): value is StoredReference {
  if (!value || typeof value !== "object") return false;
  const row = value as StoredReference;
  return row.status === "active" || row.status === "archived";
}

export function activeCharacterReferences(notes: string): StoredReference[] {
  return parseReferenceBundle(notes).bundle.supporting.filter((ref) => ref.status === "active");
}

/** Writes the same reference bundle the existing character resolver already reads. */
export function attachCharacterReference(
  notes: string,
  reference: Omit<StoredReference, "status" | "uploadedAt" | "id"> & { id?: string },
): string {
  const current = parseReferenceBundle(notes);
  const supporting = current.bundle.supporting.filter(
    (ref) => !(ref.status === "active" && ref.role === reference.role && ref.label === reference.label),
  );
  supporting.push({
    id: reference.id ?? `ref-${supporting.length + 1}`,
    role: reference.role,
    imageUrl: reference.imageUrl,
    storageKey: reference.storageKey,
    label: reference.label,
    uploadedAt: new Date().toISOString(),
    status: "active",
  });
  return [current.human, REFS_MARKER, JSON.stringify({ ...current.bundle, version: 1, supporting })]
    .filter(Boolean)
    .join("\n");
}
