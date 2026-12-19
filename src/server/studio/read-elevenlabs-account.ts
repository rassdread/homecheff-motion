/**
 * Read-only ElevenLabs account view. Does not create a voice or speak a line.
 */

export type ElevenLabsAccountSnapshot = {
  configured: boolean;
  httpStatus: number | null;
  source: "account" | "voices" | "unavailable";
  tier: string | null;
  status: string | null;
  characterCount: number | null;
  characterLimit: number | null;
  voiceLimit: number | null;
  voiceAddEditLimit: number | null;
  professionalVoiceLimit: number | null;
  canUseInstantVoiceCloning: boolean | null;
  canUseProfessionalVoiceCloning: boolean | null;
  clonedVoiceCount: number | null;
  clonedVoiceNames: string[];
  error: string | null;
};

function numberField(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  return typeof value === "number" ? value : null;
}

function booleanField(record: Record<string, unknown>, key: string): boolean | null {
  const value = record[key];
  return typeof value === "boolean" ? value : null;
}

function emptySnapshot(error: string | null): ElevenLabsAccountSnapshot {
  return {
    configured: false,
    httpStatus: null,
    source: "unavailable",
    tier: null,
    status: null,
    characterCount: null,
    characterLimit: null,
    voiceLimit: null,
    voiceAddEditLimit: null,
    professionalVoiceLimit: null,
    canUseInstantVoiceCloning: null,
    canUseProfessionalVoiceCloning: null,
    clonedVoiceCount: null,
    clonedVoiceNames: [],
    error,
  };
}

async function readCustomVoices(
  headers: HeadersInit,
): Promise<{ count: number; names: string[] } | null> {
  try {
    const voicesResponse = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    if (!voicesResponse.ok) return null;
    const voicesBody = (await voicesResponse.json()) as { voices?: Array<{ name?: unknown; category?: unknown }> };
    const custom = (voicesBody.voices ?? []).filter((voice) => {
      const category = typeof voice.category === "string" ? voice.category : "";
      return category === "cloned" || category === "professional";
    });
    const clonedFirst = [...custom].sort((left, right) => {
      const rank = (voice: { category?: unknown }) => (voice.category === "cloned" ? 0 : 1);
      return rank(left) - rank(right);
    });
    return {
      count: custom.length,
      names: clonedFirst
        .map((voice) => (typeof voice.name === "string" ? voice.name : ""))
        .filter(Boolean)
        .slice(0, 20),
    };
  } catch {
    return null;
  }
}

export async function readElevenLabsAccount(): Promise<ElevenLabsAccountSnapshot> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return emptySnapshot("ELEVENLABS_NOT_CONFIGURED");
  const headers = { "xi-api-key": key };
  let subscriptionResponse: Response;
  try {
    subscriptionResponse = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
      headers,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ...emptySnapshot("ELEVENLABS_NETWORK"), configured: true };
  }
  if (!subscriptionResponse.ok) {
    const detail = await subscriptionResponse.text();
    const missingUserRead = subscriptionResponse.status === 401 && (detail.includes("user_read") || detail.includes("missing_permissions"));
    const voices = await readCustomVoices(headers);
    return {
      ...emptySnapshot(missingUserRead ? "ELEVENLABS_USER_READ_MISSING" : "ELEVENLABS_SUBSCRIPTION_UNREADABLE"),
      configured: true,
      httpStatus: subscriptionResponse.status,
      source: voices ? "voices" : "unavailable",
      clonedVoiceCount: voices?.count ?? null,
      clonedVoiceNames: voices?.names ?? [],
    };
  }
  const body = (await subscriptionResponse.json()) as Record<string, unknown>;
  const voices = await readCustomVoices(headers);
  const clonedVoiceCount = voices?.count ?? null;
  const clonedVoiceNames = voices?.names ?? [];
  return {
    configured: true,
    httpStatus: subscriptionResponse.status,
    source: "account",
    tier: typeof body.tier === "string" ? body.tier : null,
    status: typeof body.status === "string" ? body.status : null,
    characterCount: numberField(body, "character_count"),
    characterLimit: numberField(body, "character_limit"),
    voiceLimit: numberField(body, "voice_limit"),
    voiceAddEditLimit: numberField(body, "voice_add_edit_counter"),
    professionalVoiceLimit: numberField(body, "professional_voice_limit"),
    canUseInstantVoiceCloning: booleanField(body, "can_use_instant_voice_cloning"),
    canUseProfessionalVoiceCloning: booleanField(body, "can_use_professional_voice_cloning"),
    clonedVoiceCount,
    clonedVoiceNames,
    error: null,
  };
}
