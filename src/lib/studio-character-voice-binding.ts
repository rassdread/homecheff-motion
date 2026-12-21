/**
 * Versioned official HomeCheff character-voice binding.
 * A stored render keeps the voice it was made with.
 * A new production always reads the current official binding.
 */

import {
  APPROVED_TTS_MODEL,
  CHEFF_CHARACTER_ID,
  DESIGNER_CHARACTER_ID,
  RASTA_CHARACTER_ID,
  SERGIO_CHARACTER_ID,
  type ApprovedCharacterVoice,
} from "@/lib/studio-approved-character-voices";

export const OFFICIAL_VOICE_BINDING_VERSION = 3;

export const RASTA_HISTORICAL_VOICE_ID = "GLpuYaUYNnusyOVvP3PM";
export const RASTA_HISTORICAL_VOICE_NAME = "Donovan Wilson";
export const RASTA_CURRENT_VOICE_ID = "dhwafD61uVd8h85wAZSE";
export const RASTA_CURRENT_VOICE_NAME = "Denzel - Jamaican, Raspy, and Deep";

export type OfficialVoiceBinding = ApprovedCharacterVoice & {
  version: number;
  effectiveFrom: string;
  historicalVoiceIds: string[];
};

export const OFFICIAL_CHARACTER_VOICE_BINDINGS: Record<string, OfficialVoiceBinding> = {
  [CHEFF_CHARACTER_ID]: {
    characterId: CHEFF_CHARACTER_ID,
    voiceId: "qbcUCuBjo1M1zPB7flaB",
    voiceName: "Victor",
    provider: "elevenlabs",
    modelId: APPROVED_TTS_MODEL,
    nativeAccent: "fr",
    creativeApproval: "approved",
    commercialPublication: "unverified",
    version: 1,
    effectiveFrom: "2026-12-10",
    historicalVoiceIds: [],
  },
  [RASTA_CHARACTER_ID]: {
    characterId: RASTA_CHARACTER_ID,
    voiceId: RASTA_CURRENT_VOICE_ID,
    voiceName: RASTA_CURRENT_VOICE_NAME,
    provider: "elevenlabs",
    modelId: "eleven_v4",
    nativeAccent: "en-JM",
    creativeApproval: "approved",
    commercialPublication: "unverified",
    version: OFFICIAL_VOICE_BINDING_VERSION,
    effectiveFrom: "2026-12-21",
    historicalVoiceIds: [RASTA_HISTORICAL_VOICE_ID],
  },
  [DESIGNER_CHARACTER_ID]: {
    characterId: DESIGNER_CHARACTER_ID,
    voiceId: "Bh4tkGuEEIADxUACafG5",
    voiceName: "Lucy",
    provider: "elevenlabs",
    modelId: APPROVED_TTS_MODEL,
    nativeAccent: "es-AR",
    creativeApproval: "approved",
    commercialPublication: "unverified",
    version: 1,
    effectiveFrom: "2026-12-10",
    historicalVoiceIds: [],
  },
  [SERGIO_CHARACTER_ID]: {
    characterId: SERGIO_CHARACTER_ID,
    voiceId: "1c1Hg7vr1SSa6iuEnDTU",
    voiceName: "Sergio",
    provider: "elevenlabs",
    modelId: APPROVED_TTS_MODEL,
    nativeAccent: "nl-Rotterdam",
    creativeApproval: "approved",
    commercialPublication: "unverified",
    version: 1,
    effectiveFrom: "2026-12-10",
    historicalVoiceIds: [],
  },
};

export function officialVoiceBinding(characterId: string): OfficialVoiceBinding | null {
  return OFFICIAL_CHARACTER_VOICE_BINDINGS[characterId.trim()] ?? null;
}

export function officialVoiceIdForSpeaker(speaker: string | null | undefined): string | null {
  const key = speaker?.trim().toLocaleLowerCase("nl") ?? "";
  if (key === "rasta") return OFFICIAL_CHARACTER_VOICE_BINDINGS[RASTA_CHARACTER_ID].voiceId;
  if (key === "cheff") return OFFICIAL_CHARACTER_VOICE_BINDINGS[CHEFF_CHARACTER_ID].voiceId;
  if (key === "designer") return OFFICIAL_CHARACTER_VOICE_BINDINGS[DESIGNER_CHARACTER_ID].voiceId;
  if (key === "sergio") return OFFICIAL_CHARACTER_VOICE_BINDINGS[SERGIO_CHARACTER_ID].voiceId;
  return null;
}

export function isHistoricalOfficialRastaVoice(voiceId: string | null | undefined): boolean {
  const id = voiceId?.replace(/^library:/, "").trim() ?? "";
  return id === RASTA_HISTORICAL_VOICE_ID;
}

export function isOfficialHomeCheffSpeaker(speaker: string | null | undefined): boolean {
  return officialVoiceIdForSpeaker(speaker) != null;
}

/**
 * New productions must not inherit a stored Donovan ID, a stale library match,
 * or a cached prompt that still names the previous official Rasta voice.
 * Stored versions keep their original voice ID.
 */
export function resolveVoiceIdForNewProduction(input: {
  characterId?: string | null;
  speaker?: string | null;
  storedVoiceId?: string | null;
  historicalPlayback?: boolean;
}): string | null {
  if (input.historicalPlayback) {
    return input.storedVoiceId?.replace(/^library:/, "").trim() || null;
  }
  const binding = input.characterId
    ? officialVoiceBinding(input.characterId)
    : null;
  const speakerVoiceId = officialVoiceIdForSpeaker(input.speaker ?? null);
  const current = binding?.voiceId ?? speakerVoiceId;
  if (!current) return input.storedVoiceId?.replace(/^library:/, "").trim() || null;
  const stored = input.storedVoiceId?.replace(/^library:/, "").trim() ?? "";
  if (!stored) return current;
  if (binding?.historicalVoiceIds.includes(stored) || isHistoricalOfficialRastaVoice(stored)) return current;
  if (stored === current) return current;
  return stored;
}

export function speechReuseAllowed(input: {
  speaker: string | null | undefined;
  storedVoiceId?: string | null;
  currentVoiceId: string | null;
  homeCheffOwner: boolean;
}): boolean {
  if (!input.currentVoiceId) return false;
  const stored = input.storedVoiceId?.replace(/^library:/, "").trim() ?? "";
  if (stored && stored === input.currentVoiceId) return true;
  if (input.homeCheffOwner && input.speaker?.trim().toLocaleLowerCase("nl") === "rasta") {
    return stored === RASTA_CURRENT_VOICE_ID;
  }
  return !stored;
}

export function officialRastaVoiceProfile(): string {
  return `library:${RASTA_CURRENT_VOICE_ID}`;
}
