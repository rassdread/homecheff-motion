/**
 * Owner-approved default voices and character speech habits.
 * A manual character-editor change still wins. This is not a global text rewrite.
 */

export const CHEFF_CHARACTER_ID = "cmxgs7c7h000xkw08txg58duk";
export const RASTA_CHARACTER_ID = "cmxgs7euv001fkw08764lu15b";
export const DESIGNER_CHARACTER_ID = "cmxgs7h62001xkw08ipk56exl";
export const SERGIO_CHARACTER_ID = "cmxgsibbu005vkw08f072si5j";

export const APPROVED_TTS_MODEL = "eleven_multilingual_v2";
export const RASTA_APPROVED_TTS_MODEL = "eleven_v4";

export type ApprovedCharacterVoice = {
  characterId: string;
  voiceId: string;
  voiceName: string;
  provider: "elevenlabs";
  modelId: typeof APPROVED_TTS_MODEL | typeof RASTA_APPROVED_TTS_MODEL;
  nativeAccent: string;
  creativeApproval: "approved";
  commercialPublication: "unverified";
};

export const APPROVED_CHARACTER_VOICES: Record<string, ApprovedCharacterVoice> = {
  [CHEFF_CHARACTER_ID]: {
    characterId: CHEFF_CHARACTER_ID,
    voiceId: "qbcUCuBjo1M1zPB7flaB",
    voiceName: "Victor",
    provider: "elevenlabs",
    modelId: APPROVED_TTS_MODEL,
    nativeAccent: "fr",
    creativeApproval: "approved",
    commercialPublication: "unverified",
  },
  [RASTA_CHARACTER_ID]: {
    characterId: RASTA_CHARACTER_ID,
    voiceId: "dhwafD61uVd8h85wAZSE",
    voiceName: "Denzel - Jamaican, Raspy, and Deep",
    provider: "elevenlabs",
    modelId: RASTA_APPROVED_TTS_MODEL,
    nativeAccent: "en-JM",
    creativeApproval: "approved",
    commercialPublication: "unverified",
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
  },
};

export function approvedVoiceForCharacter(characterId: string): ApprovedCharacterVoice | null {
  return APPROVED_CHARACTER_VOICES[characterId.trim()] ?? null;
}

/** Rasta says brother, including in Dutch. Other characters are left unchanged. */
export function applyApprovedDialoguePersonality(characterId: string, text: string): string {
  if (characterId.trim() !== RASTA_CHARACTER_ID) return text;
  return text.replace(/\bbroer\b/gi, (word) => (word[0] === "B" ? "Brother" : "brother"));
}

export type PhraseDelivery = {
  text?: string;
  relativeSpeed?: number;
  pauseAfterMs?: number;
};

/** Creative timing for one line. These marks are not spoken and are not provider parameters. */
export const CHEFF_PUNCHLINE_DELIVERY: PhraseDelivery[] = [
  { text: "GROWN", relativeSpeed: 0.95 },
  { text: "mon ami", relativeSpeed: 1.15, pauseAfterMs: 280 },
  { text: "Niet blowen", relativeSpeed: 0.95 },
];

export function deliveryIsSilentDirection(plan: PhraseDelivery[]): boolean {
  return plan.every((part) => !part.text?.includes("[") && (part.pauseAfterMs ?? 0) >= 0);
}
