/**
 * Reusable commercial-rights register for episode voices.
 * A later episode reuses a verified row until the subscription or terms change.
 */

export type VoiceRightsRecord = {
  speaker: string;
  provider: "elevenlabs";
  voiceId: string;
  voiceName: string;
  category: "cloned" | "professional" | "premade" | "unknown";
  modelId: string;
  generatedAt: string;
  commercialPublication: "verified" | "unverified";
  missingEvidence: string[];
};

export const LAMP_VOICE_RIGHTS: VoiceRightsRecord[] = [
  {
    speaker: "Sergio",
    provider: "elevenlabs",
    voiceId: "1c1Hg7vr1SSa6iuEnDTU",
    voiceName: "Sergio – Nederlands",
    category: "cloned",
    modelId: "eleven_v3",
    generatedAt: "2026-12-18",
    commercialPublication: "unverified",
    missingEvidence: [
      "ElevenLabs-abonnement op de generatiedatum, factuur of abonnementsscherm",
      "Schriftelijke toestemming voor commercieel gebruik van de gekloonde stem",
    ],
  },
  {
    speaker: "Rasta",
    provider: "elevenlabs",
    voiceId: "GLpuYaUYNnusyOVvP3PM",
    voiceName: "Donovan Wilson",
    category: "professional",
    modelId: "eleven_multilingual_v2",
    generatedAt: "2026-12-18",
    commercialPublication: "unverified",
    missingEvidence: [
      "ElevenLabs-abonnement op de generatiedatum, factuur of abonnementsscherm",
    ],
  },
  {
    speaker: "DESIGNER",
    provider: "elevenlabs",
    voiceId: "Bh4tkGuEEIADxUACafG5",
    voiceName: "Lucy",
    category: "professional",
    modelId: "eleven_multilingual_v2",
    generatedAt: "2026-12-18",
    commercialPublication: "unverified",
    missingEvidence: [
      "ElevenLabs-abonnement op de generatiedatum, factuur of abonnementsscherm",
    ],
  },
  {
    speaker: "CHEFF",
    provider: "elevenlabs",
    voiceId: "qbcUCuBjo1M1zPB7flaB",
    voiceName: "Victor",
    category: "professional",
    modelId: "eleven_multilingual_v2",
    generatedAt: "2026-12-18",
    commercialPublication: "unverified",
    missingEvidence: [
      "ElevenLabs-abonnement op de generatiedatum, factuur of abonnementsscherm",
    ],
  },
];

export function voiceRightsNeedRefresh(input: {
  storedTier: string | null;
  currentTier: string | null;
  termsUpdatedAt: string;
  checkedTermsAt: string;
}): boolean {
  return input.storedTier !== input.currentTier || input.termsUpdatedAt !== input.checkedTermsAt;
}

export function allLampVoicesVerified(): boolean {
  return LAMP_VOICE_RIGHTS.every((row) => row.commercialPublication === "verified");
}
