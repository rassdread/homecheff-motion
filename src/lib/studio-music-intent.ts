/**
 * Music reuse depends on an explicit intent and a versioned fingerprint.
 * An existing standaloneMusicUrl never overrides a changed music wish.
 */

import { createHash } from "node:crypto";

export const MUSIC_INTENTS = [
  "KEEP_EXISTING_MUSIC",
  "SELECT_LIBRARY_MUSIC",
  "GENERATE_NEW_MUSIC",
  "UPLOAD_OWN_MUSIC",
  "SELECT_TIKTOK_MUSIC",
  "REMOVE_MUSIC",
] as const;

export type MusicIntent = (typeof MUSIC_INTENTS)[number];

export type MusicAdjustmentKind =
  | "volume"
  | "timing"
  | "fade"
  | "ducking"
  | "trim"
  | "extend"
  | "replace"
  | "remove"
  | "none";

export type MusicFingerprintInput = {
  ownerId: string;
  projectId: string;
  intent: MusicIntent;
  source: string;
  style: string;
  genre: string;
  durationSeconds: number;
  tempoBpm: number | null;
  instrumentation: string;
  mood: string;
  instrumental: boolean;
  provider: string;
  model: string;
  instructions: string;
  rightsStatus: string;
};

export type MusicReuseDecision = {
  reuse: boolean;
  reason: string;
  generate: boolean;
  localAdjustOnly: boolean;
};

function folded(value: string): string {
  return value.toLocaleLowerCase("nl");
}

export function musicFingerprint(input: MusicFingerprintInput): string {
  const payload = {
    ownerId: input.ownerId,
    projectId: input.projectId,
    intent: input.intent,
    source: input.source,
    style: input.style.trim().toLowerCase(),
    genre: input.genre.trim().toLowerCase(),
    durationSeconds: Math.round(input.durationSeconds * 1000) / 1000,
    tempoBpm: input.tempoBpm,
    instrumentation: input.instrumentation.trim().toLowerCase(),
    mood: input.mood.trim().toLowerCase(),
    instrumental: input.instrumental,
    provider: input.provider,
    model: input.model,
    instructions: input.instructions.trim().toLowerCase(),
    rightsStatus: input.rightsStatus,
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function isMusicVolumeInstruction(message: string): boolean {
  return classifyMusicAdjustment(message) === "volume";
}

export function classifyMusicAdjustment(message: string): MusicAdjustmentKind {
  const text = folded(message);
  if (/zonder muziek|muziek (eraf|weg)|verwijder de muziek|geen muziek/.test(text)) return "remove";
  if (/andere muziek|nieuwe muziek|andere stijl|maak (de )?muziek opnieuw|nieuwe variant/.test(text)) return "replace";
  if (/ducking|zachter tijdens het praten|zachter tijdens spraak/.test(text)) return "ducking";
  if (/muziek.{0,24}(zachter|harder)|(zachter|harder).{0,24}muziek|volume/.test(text)) return "volume";
  if (/fade|uitfaden|infaden/.test(text)) return "fade";
  if (/inkorten|korter maken/.test(text)) return "trim";
  if (/verlengen|langer maken/.test(text)) return "extend";
  if (/timing|eerder laten beginnen|later laten beginnen/.test(text)) return "timing";
  return "none";
}

export function classifyMusicIntent(message: string): MusicIntent | null {
  const text = folded(message);
  if (/zonder muziek|muziek (eraf|weg)|verwijder de muziek|geen muziek/.test(text)) return "REMOVE_MUSIC";
  if (/eigen muziek|upload.*muziek|mijn eigen nummer/.test(text)) return "UPLOAD_OWN_MUSIC";
  if (/tiktok/.test(text) && /muziek|nummer|track/.test(text)) return "SELECT_TIKTOK_MUSIC";
  if (/bibliotheek|bestaande muziek|zelfde muziek als de vorige|nummer dat ik net heb opgeslagen|opgeslagen nummer/.test(text)) return "SELECT_LIBRARY_MUSIC";
  if (/zelfde muziek|houd de muziek|behoud de muziek|gebruik dezelfde muziek/.test(text)) return "KEEP_EXISTING_MUSIC";
  if (/nieuwe muziek|andere muziek|laat (nieuwe )?muziek maken|drie voorbeelden|kerstreggae|caribbean christmas|jamaican christmas/.test(text)) {
    return "GENERATE_NEW_MUSIC";
  }
  if (/meer reggae|minder kerstbelletjes|meer caribische|iets vrolijker|muziek vrolijker|vrolijkere muziek|tropische caribbean|grappige kerstreggae|rustige kerstreggae/.test(text)) {
    return "GENERATE_NEW_MUSIC";
  }
  return null;
}

export function musicAdjustmentNeedsGeneration(kind: MusicAdjustmentKind): boolean {
  return kind === "replace";
}

export function musicReuseDecision(input: {
  intent: MusicIntent;
  previousFingerprint: string | null;
  nextFingerprint: string;
  previousOwnerId: string | null;
  nextOwnerId: string;
  previousProjectId: string | null;
  nextProjectId: string;
  previousStandaloneMusicUrl: string | null;
  rightsAllowReuse: boolean;
  explicitKeep: boolean;
}): MusicReuseDecision {
  if (input.intent === "REMOVE_MUSIC") {
    return { reuse: false, reason: "music_removed", generate: false, localAdjustOnly: true };
  }
  if (input.previousOwnerId && input.previousOwnerId !== input.nextOwnerId) {
    return { reuse: false, reason: "owner_mismatch", generate: input.intent === "GENERATE_NEW_MUSIC", localAdjustOnly: false };
  }
  if (input.previousProjectId && input.previousProjectId !== input.nextProjectId && input.intent !== "KEEP_EXISTING_MUSIC") {
    return { reuse: false, reason: "project_mismatch", generate: input.intent === "GENERATE_NEW_MUSIC", localAdjustOnly: false };
  }
  if (!input.rightsAllowReuse) {
    return { reuse: false, reason: "rights_block_reuse", generate: false, localAdjustOnly: false };
  }
  if (input.intent === "KEEP_EXISTING_MUSIC" && input.previousStandaloneMusicUrl) {
    const fingerprintsMatch = Boolean(input.previousFingerprint) && input.previousFingerprint === input.nextFingerprint;
    const legacyKeep = !input.previousFingerprint && !input.nextFingerprint;
    if (fingerprintsMatch || legacyKeep || input.explicitKeep && (!input.nextFingerprint || fingerprintsMatch || !input.previousFingerprint)) {
      return { reuse: true, reason: fingerprintsMatch ? "matching_fingerprint" : "explicit_keep_existing_track", generate: false, localAdjustOnly: false };
    }
  }
  if (input.intent === "GENERATE_NEW_MUSIC" || input.intent === "SELECT_LIBRARY_MUSIC" || input.intent === "UPLOAD_OWN_MUSIC" || input.intent === "SELECT_TIKTOK_MUSIC") {
    return {
      reuse: false,
      reason: "changed_music_wish",
      generate: input.intent === "GENERATE_NEW_MUSIC",
      localAdjustOnly: false,
    };
  }
  return { reuse: false, reason: "no_reusable_music", generate: false, localAdjustOnly: false };
}

export function staleStandaloneMusicMustNotWin(input: {
  previousUrl: string | null;
  previousFingerprint: string | null;
  nextFingerprint: string;
  intent: MusicIntent;
}): boolean {
  if (!input.previousUrl) return true;
  if (input.intent !== "KEEP_EXISTING_MUSIC") return true;
  return input.previousFingerprint === input.nextFingerprint;
}

export function musicWishFromMessages(messages: string[]): MusicIntent {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const intent = classifyMusicIntent(messages[index] ?? "");
    if (intent) return intent;
  }
  return "KEEP_EXISTING_MUSIC";
}

export function carryStandaloneMusic(input: {
  messages: string[];
  previousUrl: string | null | undefined;
  previousFingerprint: string | null | undefined;
  nextFingerprint: string;
  ownerId: string;
  projectId: string;
  previousOwnerId?: string | null;
  previousProjectId?: string | null;
}): string | undefined {
  const intent = musicWishFromMessages(input.messages);
  const decision = musicReuseDecision({
    intent,
    previousFingerprint: input.previousFingerprint ?? null,
    nextFingerprint: input.nextFingerprint,
    previousOwnerId: input.previousOwnerId ?? input.ownerId,
    nextOwnerId: input.ownerId,
    previousProjectId: input.previousProjectId ?? input.projectId,
    nextProjectId: input.projectId,
    previousStandaloneMusicUrl: input.previousUrl ?? null,
    rightsAllowReuse: true,
    explicitKeep: intent === "KEEP_EXISTING_MUSIC",
  });
  return decision.reuse ? input.previousUrl ?? undefined : undefined;
}
