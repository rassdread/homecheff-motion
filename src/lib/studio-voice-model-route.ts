/**
 * Chooses the speech model for one voice request.
 * An omitted choice stays on multilingual v2. That is the historical default
 * and the model of the approved character auditions. Automatic v3/v4 switching
 * stays off unless STUDIO_EXPRESSIVE_TTS_ROUTING is explicitly enabled, and it
 * never replaces a locked approved character voice.
 */

import { approvedVoiceForCharacter } from "@/lib/studio-approved-character-voices";
import { resolveVoiceIdForNewProduction } from "@/lib/studio-character-voice-binding";
import { resolveTtsModel, type KnownTtsModel } from "@/lib/elevenlabs-voice";

export type VoiceProductionKind =
  | "expressive_dialogue"
  | "commercial"
  | "narration"
  | "multilingual_character"
  | "low_latency";

/** Account GET /v1/models on 11 Dec 2026. Not a creative approval. */
export const ACCOUNT_TTS_MODEL_LIMITS: Record<string, number> = {
  eleven_multilingual_v2: 10_000,
  eleven_v3: 5_000,
  eleven_v4: 100_000,
  eleven_v4_turbo: 100_000,
  eleven_flash_v2_5: 40_000,
};

export function speechModelIdFromMetadata(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const id = (value as { speechModelId?: unknown }).speechModelId;
  if (typeof id !== "string") return "";
  const trimmed = id.trim();
  if (!trimmed) return "";
  const resolved = resolveTtsModel(trimmed);
  return resolved.ok && resolved.explicit ? resolved.modelId : "";
}

export function isExpressiveTtsRoutingEnabled(): boolean {
  const raw = process.env.STUDIO_EXPRESSIVE_TTS_ROUTING?.trim().toLowerCase() ?? "";
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}

export type VoiceModelRoute = {
  ok: true;
  modelId: KnownTtsModel;
  voiceId: string | null;
  source: "explicit_user" | "stored_project" | "character_reference" | "historical_default" | "automatic_expressive";
  recommendedModelId: string;
  automaticSwitchApplied: boolean;
  creativePerformance: "approved_v2" | "unverified";
  recommendationReason: string;
};

export type VoiceModelRouteFailure = {
  ok: false;
  reason: "unsupported_tts_model" | "text_exceeds_model_limit";
  modelId?: string;
};

function recommendModel(input: {
  characterId?: string | null;
  production?: VoiceProductionKind | null;
  language?: string | null;
}): { modelId: string; reason: string } {
  const approved = input.characterId ? approvedVoiceForCharacter(input.characterId) : null;
  if (approved) {
    return {
      modelId: approved.modelId,
      reason: "approved_voice_keeps_v2_until_accent_is_heard_on_a_newer_model",
    };
  }
  if (input.production === "low_latency") {
    return { modelId: "eleven_v4_turbo", reason: "latency_model_is_available_but_not_creatively_approved" };
  }
  if (input.production === "narration") {
    return { modelId: "eleven_multilingual_v2", reason: "calm_narration_stays_on_the_proven_model" };
  }
  if (input.production === "expressive_dialogue" || input.production === "commercial") {
    return { modelId: "eleven_v4", reason: "v4_is_the_documented_expressive_model_and_is_not_yet_heard" };
  }
  return { modelId: "eleven_multilingual_v2", reason: "no_production_need_for_a_newer_model" };
}

export function resolveVoiceModelRoute(input: {
  requestedModelId?: string | null;
  storedModelId?: string | null;
  characterId?: string | null;
  voiceId?: string | null;
  voiceLocked?: boolean;
  textLength: number;
  language?: string | null;
  production?: VoiceProductionKind | null;
}): VoiceModelRoute | VoiceModelRouteFailure {
  const approved = input.characterId ? approvedVoiceForCharacter(input.characterId) : null;
  const voiceId = resolveVoiceIdForNewProduction({
    characterId: input.characterId,
    storedVoiceId: input.voiceLocked && approved ? approved.voiceId : input.voiceId?.trim() || approved?.voiceId || null,
  });
  const recommendation = recommendModel(input);
  const length = Math.max(0, input.textLength);

  const explicit = input.requestedModelId?.trim() ?? "";
  if (explicit) {
    const resolved = resolveTtsModel(explicit);
    if (!resolved.ok) return { ok: false, reason: "unsupported_tts_model", modelId: explicit };
    const limit = ACCOUNT_TTS_MODEL_LIMITS[resolved.modelId];
    if (limit != null && length > limit) {
      return { ok: false, reason: "text_exceeds_model_limit", modelId: resolved.modelId };
    }
    return {
      ok: true,
      modelId: resolved.modelId,
      voiceId,
      source: "explicit_user",
      recommendedModelId: recommendation.modelId,
      automaticSwitchApplied: false,
      creativePerformance: resolved.modelId === "eleven_multilingual_v2" ? "approved_v2" : "unverified",
      recommendationReason: recommendation.reason,
    };
  }

  const stored = input.storedModelId?.trim() ?? "";
  if (stored) {
    const resolved = resolveTtsModel(stored);
    if (!resolved.ok) return { ok: false, reason: "unsupported_tts_model", modelId: stored };
    const limit = ACCOUNT_TTS_MODEL_LIMITS[resolved.modelId];
    if (limit != null && length > limit) {
      return { ok: false, reason: "text_exceeds_model_limit", modelId: resolved.modelId };
    }
    return {
      ok: true,
      modelId: resolved.modelId,
      voiceId,
      source: "stored_project",
      recommendedModelId: recommendation.modelId,
      automaticSwitchApplied: false,
      creativePerformance: resolved.modelId === "eleven_multilingual_v2" ? "approved_v2" : "unverified",
      recommendationReason: recommendation.reason,
    };
  }

  if (approved) {
    return {
      ok: true,
      modelId: approved.modelId,
      voiceId,
      source: "character_reference",
      recommendedModelId: recommendation.modelId,
      automaticSwitchApplied: false,
      creativePerformance: "approved_v2",
      recommendationReason: recommendation.reason,
    };
  }

  const canAuto =
    isExpressiveTtsRoutingEnabled() &&
    recommendation.modelId === "eleven_v4" &&
    length <= ACCOUNT_TTS_MODEL_LIMITS.eleven_v4;
  if (canAuto) {
    return {
      ok: true,
      modelId: "eleven_v4",
      voiceId,
      source: "automatic_expressive",
      recommendedModelId: "eleven_v4",
      automaticSwitchApplied: true,
      creativePerformance: "unverified",
      recommendationReason: recommendation.reason,
    };
  }

  return {
    ok: true,
    modelId: "eleven_multilingual_v2",
    voiceId,
    source: "historical_default",
    recommendedModelId: recommendation.modelId,
    automaticSwitchApplied: false,
    creativePerformance: "approved_v2",
    recommendationReason: recommendation.reason,
  };
}
