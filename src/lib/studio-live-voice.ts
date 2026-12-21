/**
 * Voice selection for the live customer route.
 * HomeCheff brand voices stay on HomeCheff productions. Other customers keep their own voices.
 */

import { APPROVED_CHARACTER_VOICES, CHEFF_CHARACTER_ID, DESIGNER_CHARACTER_ID, RASTA_CHARACTER_ID, SERGIO_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { isCommercialSpeaker, isHomeCheffOwnerEmail, officialHomeCheffBrandVoiceRequest } from "@/lib/studio-homecheff-brand-voice";

export type LiveVoiceChoice = {
  voiceId: string;
  modelId: string;
  language: string;
  settings: Record<string, unknown>;
};

export function resolveLiveVoice(input: {
  speaker: string | null;
  ownerEmail?: string | null;
  libraryVoices?: Array<{ name: string; voiceId: string }>;
}): LiveVoiceChoice {
  if (isCommercialSpeaker(input.speaker) || input.speaker === "Emma") {
    if (!isHomeCheffOwnerEmail(input.ownerEmail)) {
      const customer = input.libraryVoices?.find((voice) => /emma|commercial|merk/i.test(voice.name));
      if (!customer) throw new Error("BRAND_VOICE_REQUIRED");
      return { voiceId: customer.voiceId, modelId: "eleven_multilingual_v2", language: "nl", settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true } };
    }
    const official = officialHomeCheffBrandVoiceRequest();
    return { voiceId: official.voiceId, modelId: official.modelId, language: official.language, settings: official.voiceSettings };
  }
  const library = input.libraryVoices?.find((voice) => input.speaker && voice.name.toLocaleLowerCase("nl") === input.speaker.toLocaleLowerCase("nl"));
  if (library) {
    return { voiceId: library.voiceId, modelId: "eleven_multilingual_v2", language: "nl", settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true } };
  }
  if (!isHomeCheffOwnerEmail(input.ownerEmail)) throw new Error("VOICE_REQUIRED");
  const key = input.speaker?.toLocaleLowerCase("nl") ?? "";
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
  return {
    voiceId,
    modelId: "eleven_multilingual_v2",
    language: "nl",
    settings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true },
  };
}
