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
  let url: URL;
  try {
    url = new URL(referenceImageUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") return null;
  const relative = decodeURIComponent(url.pathname);
  if (!relative.startsWith("/") || relative.includes("\0")) return null;
  const parts = relative.split("/").filter(Boolean);
  if (parts.some((part) => part === "..")) return null;
  const root = resolve(publicRoot);
  const file = resolve(join(root, ...parts));
  if (file !== root && !file.startsWith(`${root}/`)) return null;
  return file;
}
