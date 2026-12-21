/**
 * Versioned character speech style.
 * Stored dialogue keeps the original spelling.
 * Internal generation may change timing, tags and selective lengthening.
 * v4 accepts stability and similarity only. Style and speed stay unused on v4.
 */

import type { CharacterSpeechStyleFields } from "@/types/studio-character-voice";

export const SPEECH_STYLE_PROFILE_VERSION = 1;

export type SpeechEmotion = "surprise" | "dry_humor" | "enthusiasm" | "distrust" | "relaxed";

export type CharacterSpeechStyle = CharacterSpeechStyleFields;

export type SpeechDeliveryPlan = {
  storedText: string;
  generationText: string;
  emotion: SpeechEmotion;
  pauseHint: "none" | "short" | "thought";
  lastWordEmphasis: boolean;
  conversationPartner: string | null;
  modelId: CharacterSpeechStyle["modelId"];
  voiceSettings: { stability: number; similarity_boost: number; style?: number; use_speaker_boost?: boolean };
};

export const RASTA_SPEECH_STYLE_DRAFT: CharacterSpeechStyle = {
  version: SPEECH_STYLE_PROFILE_VERSION,
  voiceId: "dhwafD61uVd8h85wAZSE",
  modelId: "eleven_v4",
  pitchSemitones: 1,
  speakingRate: 1,
  intraSentenceTempoVariation: 0.55,
  melody: 0.62,
  accent: "en-JM",
  vowelLengthening: 0.4,
  pauseBehavior: 0.5,
  emotionalExpression: 0.68,
  comicTiming: 0.6,
  characterPronunciation: 0.45,
  intensity: 0.58,
  locked: true,
  ownerChoicePending: false,
};

const EMOTION_TAGS: Record<SpeechEmotion, string> = {
  surprise: "[surprised]",
  dry_humor: "[dry amusement]",
  enthusiasm: "[playful]",
  distrust: "[curious]",
  relaxed: "[relaxed, playful]",
};

function clampUnit(value: unknown, fallback: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(1, numeric));
}

export function parseCharacterSpeechStyle(raw: unknown, fallbackVoiceId = ""): CharacterSpeechStyle | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as Partial<CharacterSpeechStyle>;
  const voiceId = typeof row.voiceId === "string" && row.voiceId.trim() ? row.voiceId.trim() : fallbackVoiceId;
  if (!voiceId) return undefined;
  const modelId = row.modelId === "eleven_v4" ? "eleven_v4" : "eleven_multilingual_v2";
  return {
    version: typeof row.version === "number" ? row.version : SPEECH_STYLE_PROFILE_VERSION,
    voiceId,
    modelId,
    pitchSemitones: typeof row.pitchSemitones === "number" ? Math.max(-3, Math.min(3, row.pitchSemitones)) : 0,
    speakingRate: typeof row.speakingRate === "number" ? Math.max(0.85, Math.min(1.15, row.speakingRate)) : 1,
    intraSentenceTempoVariation: clampUnit(row.intraSentenceTempoVariation, 0.4),
    melody: clampUnit(row.melody, 0.4),
    accent: typeof row.accent === "string" ? row.accent.trim().slice(0, 24) : "",
    vowelLengthening: clampUnit(row.vowelLengthening, 0.25),
    pauseBehavior: clampUnit(row.pauseBehavior, 0.35),
    emotionalExpression: clampUnit(row.emotionalExpression, 0.45),
    comicTiming: clampUnit(row.comicTiming, 0.35),
    characterPronunciation: clampUnit(row.characterPronunciation, 0.3),
    intensity: clampUnit(row.intensity, 0.45),
    locked: row.locked === true,
    ownerChoicePending: row.ownerChoicePending === true,
  };
}

export function inferSpeechEmotion(text: string, fallback: SpeechEmotion = "relaxed"): SpeechEmotion {
  const value = text.toLocaleLowerCase("nl");
  if (/(twintig|hoe dan|verdwenen|\?)/.test(value)) return "surprise";
  if (/(wacht|rustig)/.test(value)) return "distrust";
  if (/(tuin|gekweekt|brother)/.test(value)) return "enthusiasm";
  if (/(man\.|hè)/.test(value)) return "dry_humor";
  return fallback;
}

function lengthenLastWord(text: string, amount: number): string {
  if (amount < 0.35) return text;
  return text.replace(/([A-Za-zÀ-ÿ]+)([.!?]*)$/u, (_all, word: string, end: string) => {
    if (word.length < 3) return `${word}${end}`;
    const vowels = [...word.matchAll(/[aeiouyáéíóúàèìòùäëïöü]/gi)];
    const vowel = vowels.at(-1)?.[0];
    if (!vowel) return `${word}${end}`;
    const extra = amount >= 0.7 ? 3 : 2;
    return `${word}${vowel.repeat(extra)}${end}`;
  });
}

export function planSpeechDelivery(input: {
  storedText: string;
  style: CharacterSpeechStyle;
  emotion?: SpeechEmotion;
  conversationPartner?: string | null;
}): SpeechDeliveryPlan {
  const storedText = input.storedText.trim();
  const partner = input.conversationPartner?.trim() || null;
  const emotion = input.emotion ?? inferSpeechEmotion(storedText);
  const partnerBoost = partner && /cheff|kok|designer|emma/i.test(partner) ? 0.06 : 0;
  const intensity = Math.max(0, Math.min(1, input.style.intensity * input.style.emotionalExpression + partnerBoost));
  const selectiveLengthening = (emotion === "surprise" || emotion === "dry_humor")
    ? input.style.vowelLengthening * intensity
    : 0;
  const withPause = (emotion === "surprise" || emotion === "distrust") && input.style.pauseBehavior >= 0.35
    ? storedText.replace(/ (twintig|hoe dan)/i, "… $1")
    : storedText;
  const generationBody = lengthenLastWord(withPause, selectiveLengthening);
  const tag = input.style.modelId === "eleven_v4" ? `${EMOTION_TAGS[emotion]} ` : "";
  const accentTag = input.style.modelId === "eleven_v4" && input.style.accent === "en-JM" && input.style.characterPronunciation >= 0.4
    ? "[strong Jamaican accent] "
    : "";
  const generationText = `${tag}${accentTag}${generationBody}`.trim();
  const stability = input.style.modelId === "eleven_v4"
    ? Math.max(0.22, 0.52 - intensity * 0.22)
    : Math.max(0.28, 0.5 - intensity * 0.12);
  return {
    storedText,
    generationText,
    emotion,
    pauseHint: emotion === "surprise" || emotion === "distrust" ? "thought" : emotion === "dry_humor" ? "short" : "none",
    lastWordEmphasis: input.style.comicTiming >= 0.4,
    conversationPartner: partner,
    modelId: input.style.modelId,
    voiceSettings: input.style.modelId === "eleven_v4"
      ? { stability, similarity_boost: 0.78 }
      : { stability, similarity_boost: 0.82, style: 0.45, use_speaker_boost: true },
  };
}

export function customerSpeechStyle(input: Partial<CharacterSpeechStyle> & { voiceId: string }): CharacterSpeechStyle {
  return {
    ...RASTA_SPEECH_STYLE_DRAFT,
    ...input,
    version: SPEECH_STYLE_PROFILE_VERSION,
    locked: input.locked === true,
    ownerChoicePending: input.ownerChoicePending !== false && input.locked !== true,
  };
}

export function storedDialogueKeepsOriginalSpelling(storedText: string, generationText: string): boolean {
  const originalWords = storedText
    .toLocaleLowerCase("nl")
    .replace(/[^\p{L}\p{N}'’]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const generated = generationText
    .replace(/\[[^\]]+\]/g, " ")
    .toLocaleLowerCase("nl")
    .replace(/[^\p{L}\p{N}'’]+/gu, " ");
  return originalWords.every((word) => generated.includes(word.replace(/(.)\1+$/u, "$1")) || generated.includes(word));
}
