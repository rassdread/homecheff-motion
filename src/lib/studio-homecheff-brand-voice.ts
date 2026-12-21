/**
 * Official HomeCheff commercial brand voice.
 * Applied only to HomeCheff-owned commercial closes, promotions and Studio ads.
 * Other customers keep their own voices. Visible characters do not lip-sync this voice-over.
 */

export const HOMECHEFF_BRAND_VOICE_ID = "9HBoEQ8LqyvVZFYDodnr";
export const HOMECHEFF_BRAND_VOICE_LABEL = "Emma — Professional Commercial";
export const HOMECHEFF_OWNER_EMAILS = ["admin@homecheff.eu", "sergio@homecheff.eu"] as const;
/** Steve owns the official series characters. This is not the unpaid brand-owner production gate. */
export const HOMECHEFF_SERIES_OWNER_EMAILS = ["admin@homecheff.eu", "sergio@homecheff.eu", "steve@homecheff.eu"] as const;
export const HOMECHEFF_SERIES_CHARACTER_IDS = [
  "cmxgs7c7h000xkw08txg58duk",
  "cmxgs7euv001fkw08764lu15b",
  "cmxgs7h62001xkw08ipk56exl",
  "cmxgsibbu005vkw08f072si5j",
] as const;

export const HOMECHEFF_BRAND_VOICE = {
  voiceId: HOMECHEFF_BRAND_VOICE_ID,
  label: HOMECHEFF_BRAND_VOICE_LABEL,
  language: "nl",
  modelId: "eleven_v4",
  onScreenPersona: false,
  settings: {
    stability: 0.55,
    similarity: 0.8,
    style: 0.32,
    speakerBoost: true,
    speed: 0.99,
  },
} as const;

export function isHomeCheffOwnerEmail(email: string | null | undefined): boolean {
  const value = email?.trim().toLowerCase() ?? "";
  return (HOMECHEFF_OWNER_EMAILS as readonly string[]).includes(value);
}

export function isHomeCheffSeriesOwnerEmail(email: string | null | undefined): boolean {
  const value = email?.trim().toLowerCase() ?? "";
  return (HOMECHEFF_SERIES_OWNER_EMAILS as readonly string[]).includes(value);
}

export function resolveCommercialVoice(input: {
  ownerEmail?: string | null;
  customerBrandVoiceId?: string | null;
  commercialClose: boolean;
}): {
  voiceId: string | null;
  source: "customer" | "homecheff-official" | "none";
  offScreen: boolean;
  applyToRandomCustomers: false;
} {
  const customerVoice = input.customerBrandVoiceId?.trim() || null;
  if (customerVoice) {
    return { voiceId: customerVoice, source: "customer", offScreen: true, applyToRandomCustomers: false };
  }
  if (input.commercialClose && isHomeCheffOwnerEmail(input.ownerEmail)) {
    return {
      voiceId: HOMECHEFF_BRAND_VOICE.voiceId,
      source: "homecheff-official",
      offScreen: true,
      applyToRandomCustomers: false,
    };
  }
  return { voiceId: null, source: "none", offScreen: true, applyToRandomCustomers: false };
}

export function commercialCloseBlocksVisibleSpeech(input: {
  commercialVoiceSource: "customer" | "homecheff-official" | "none";
  visibleCharacterSpeaking: boolean;
}): boolean {
  return input.commercialVoiceSource !== "none" && input.visibleCharacterSpeaking;
}

/** Settings that produced the approved episode 1 and 2 Emma masters. */
export function officialHomeCheffBrandVoiceRequest() {
  return {
    voiceId: HOMECHEFF_BRAND_VOICE.voiceId,
    modelId: HOMECHEFF_BRAND_VOICE.modelId,
    language: HOMECHEFF_BRAND_VOICE.language,
    voiceSettings: {
      stability: HOMECHEFF_BRAND_VOICE.settings.stability,
      similarity_boost: HOMECHEFF_BRAND_VOICE.settings.similarity,
      style: HOMECHEFF_BRAND_VOICE.settings.style,
      use_speaker_boost: HOMECHEFF_BRAND_VOICE.settings.speakerBoost,
      speed: HOMECHEFF_BRAND_VOICE.settings.speed,
    },
  };
}

export function isCommercialSpeaker(speakerId: string | null | undefined): boolean {
  const value = speakerId?.trim().toLowerCase() ?? "";
  return value === "emma" || value === "commercial" || value === "brand" || value === "voice-over";
}
