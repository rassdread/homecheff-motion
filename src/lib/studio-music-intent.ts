/**
 * Music reuse depends on an explicit intent and a versioned fingerprint.
 * An existing standaloneMusicUrl never overrides a changed music wish.
 */

import { createHash } from "node:crypto";
import { requestsElectronicMusic, requestsFittingMusic, requestsMusicRemoval } from "@/lib/studio-music-request";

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
  if (requestsMusicRemoval(text)) return "remove";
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
  if (requestsMusicRemoval(text)) return "REMOVE_MUSIC";
  if (/eigen muziek|upload.*muziek|mijn eigen nummer/.test(text)) return "UPLOAD_OWN_MUSIC";
  if (/tiktok/.test(text) && /muziek|nummer|track/.test(text)) return "SELECT_TIKTOK_MUSIC";
  if (/(?:muziek|music|nummer|track)[^.!?\n]{0,40}(?:bibliotheek|library)|(?:bibliotheek|library)[^.!?\n]{0,40}(?:muziek|music|nummer|track)|bestaande muziek|zelfde muziek als de vorige|nummer dat ik net heb opgeslagen|opgeslagen nummer/.test(text)) return "SELECT_LIBRARY_MUSIC";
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
  const turns = messages.flatMap((message) => message.split(/\n+/));
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const text = turns[index] ?? "";
    const intent = classifyMusicIntent(text);
    if (intent) return intent;
    if (requestsElectronicMusic(text) || requestsFittingMusic(text)) return "GENERATE_NEW_MUSIC";
  }
  return "KEEP_EXISTING_MUSIC";
}

/** Commercials and music videos keep a continuous generated bed unless music is excluded. */
export function liveProductionWantsNewMusic(messages: string[]): boolean {
  const wish = musicWishFromMessages(messages);
  if (wish === "REMOVE_MUSIC") return false;
  if (wish === "GENERATE_NEW_MUSIC") return true;
  const text = messages.join("\n");
  if (/\b(?:zonder|geen|without|no)\s+(?:achtergrond[- ]?|background\s+)?(?:muziek|music|soundtrack)\b/i.test(text)) return false;
  return /\b(?:commercial|reclame(?:video|film)?|muziekvideo|music video|muziekclip)\b/i.test(text);
}

export function productionMusicPrompt(messages: string[], selectedTitle?: string | null): string {
  const musicTurn = messages.flatMap((message) => message.split(/\n+/)).reverse().find((text) =>
    classifyMusicIntent(text) != null || requestsElectronicMusic(text) || requestsFittingMusic(text));
  if (musicTurn && requestsElectronicMusic(musicTurn)) {
    return "Instrumental refined electronic soundtrack, warm restrained synth textures, a precise understated pulse and a clean ending; no vocals, leave room for dialogue.";
  }
  if (selectedTitle) return `Instrumental ${selectedTitle}, no vocals, leave room for dialogue`;
  if (messages.some((text) => /kerst|christmas|reggae/i.test(text))) {
    return "Instrumental reggae Christmas groove, warm offbeat guitar, light drums, festive and relaxed, no vocals, no cartoon stingers";
  }
  return "Instrumental background soundtrack with a clean opening and ending, no vocals, leave room for dialogue. Follow the production brief:\n"
    + messages.join("\n").slice(0, 1000);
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
