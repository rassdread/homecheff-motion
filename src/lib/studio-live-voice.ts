/**
 * Voice selection for the live customer route.
 * HomeCheff brand voices stay on HomeCheff productions. Other customers keep their own voices.
 */

import { APPROVED_CHARACTER_VOICES, approvedVoiceForCharacter, CHEFF_CHARACTER_ID, DESIGNER_CHARACTER_ID, RASTA_CHARACTER_ID, SERGIO_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { isOfficialHomeCheffSpeaker, officialVoiceIdForSpeaker } from "@/lib/studio-character-voice-binding";
import { canonicalCharacterName } from "@/lib/studio-character-production-lock";
import { isCommercialSpeaker, isHomeCheffOwnerEmail, isHomeCheffSeriesOwnerEmail, officialHomeCheffBrandVoiceRequest } from "@/lib/studio-homecheff-brand-voice";
import { EVA_DUTCH_VOICE } from "@/lib/studio-affiliate-film-budget";

export type LiveVoiceChoice = {
  voiceId: string;
  modelId: string;
  language: string;
  settings: Record<string, unknown>;
};

function seriesSpeakerName(speaker: string | null | undefined): string | null {
  const key = canonicalCharacterName(speaker ?? "").toLocaleLowerCase("nl");
  if (!key) return null;
  for (const name of ["cheff", "designer", "rasta", "sergio"]) {
    if (key === name || key.startsWith(`${name} `)) return name;
  }
  return speaker?.trim().toLocaleLowerCase("nl") ?? key;
}

export function resolveLiveVoice(input: {
  speaker: string | null;
  ownerEmail?: string | null;
  libraryVoices?: Array<{ name: string; voiceId: string }>;
  characterId?: string | null;
  parentCharacterId?: string | null;
}): LiveVoiceChoice {
  const officialId = input.parentCharacterId || input.characterId;
  const approved = officialId ? approvedVoiceForCharacter(officialId) : null;
  if (approved && isHomeCheffSeriesOwnerEmail(input.ownerEmail)) {
    if (officialId === RASTA_CHARACTER_ID) {
      return {
        voiceId: approved.voiceId,
        modelId: "eleven_v4",
        language: "nl",
        settings: { stability: 0.3, similarity_boost: 0.78 },
      };
    }
    return {
      voiceId: approved.voiceId,
      modelId: "eleven_multilingual_v2",
      language: "nl",
      settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true },
    };
  }
  if (isCommercialSpeaker(input.speaker) || input.speaker === "Emma") {
    if (!isHomeCheffOwnerEmail(input.ownerEmail)) {
      const customer = input.libraryVoices?.find((voice) => /emma|commercial|merk/i.test(voice.name));
      if (!customer) throw new Error("BRAND_VOICE_REQUIRED");
      return { voiceId: customer.voiceId, modelId: "eleven_multilingual_v2", language: "nl", settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true } };
    }
    const official = officialHomeCheffBrandVoiceRequest();
    return { voiceId: official.voiceId, modelId: official.modelId, language: official.language, settings: official.voiceSettings };
  }
  const seriesSpeaker = seriesSpeakerName(input.speaker);
  if (isHomeCheffSeriesOwnerEmail(input.ownerEmail) && isOfficialHomeCheffSpeaker(seriesSpeaker)) {
    const officialId = officialVoiceIdForSpeaker(seriesSpeaker);
    if (!officialId) throw new Error("VOICE_REQUIRED");
    if (seriesSpeaker === "rasta") {
      return {
        voiceId: officialId,
        modelId: "eleven_v4",
        language: "nl",
        settings: { stability: 0.3, similarity_boost: 0.78 },
      };
    }
    return {
      voiceId: officialId,
      modelId: "eleven_multilingual_v2",
      language: "nl",
      settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true },
    };
  }
  const library = input.libraryVoices?.find((voice) => input.speaker && voice.name.toLocaleLowerCase("nl") === input.speaker.toLocaleLowerCase("nl"));
  if (library) {
    return { voiceId: library.voiceId, modelId: "eleven_multilingual_v2", language: "nl", settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true } };
  }
  if (!isHomeCheffSeriesOwnerEmail(input.ownerEmail)) throw new Error("VOICE_REQUIRED");
  if (/^eva\b/i.test(input.speaker ?? "")) {
    return {
      voiceId: EVA_DUTCH_VOICE.voiceId,
      modelId: "eleven_multilingual_v2",
      language: "nl",
      settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true },
    };
  }
  const key = seriesSpeakerName(input.speaker) ?? "";
  const voiceId = key === "rasta"
    ? APPROVED_CHARACTER_VOICES[RASTA_CHARACTER_ID].voiceId
    : key === "cheff"
      ? APPROVED_CHARACTER_VOICES[CHEFF_CHARACTER_ID].voiceId
      : key === "sergio"
        ? APPROVED_CHARACTER_VOICES[SERGIO_CHARACTER_ID].voiceId
        : key === "designer"
          ? APPROVED_CHARACTER_VOICES[DESIGNER_CHARACTER_ID].voiceId
          : null;
  if (!voiceId) throw new Error("VOICE_REQUIRED");
  if (key === "rasta") {
    return {
      voiceId,
      modelId: "eleven_v4",
      language: "nl",
      settings: { stability: 0.3, similarity_boost: 0.78 },
    };
  }
  return {
    voiceId,
    modelId: "eleven_multilingual_v2",
    language: "nl",
    settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true },
  };
}
