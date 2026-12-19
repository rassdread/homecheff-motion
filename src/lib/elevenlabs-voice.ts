/**
 * Studio V28 — ElevenLabs request planning (no API calls).
 */

import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import {
  getVoiceProfilePreset,
  normalizeStudioNarrationMode,
  normalizeStudioVoiceProfileId,
  type StudioVoiceProfilePreset,
} from "@/lib/studio-voice-profiles";
import { parseVoiceProfileRef } from "@/lib/studio-voice-profile-ref";
import { cleanVoiceScript } from "@/lib/studio-voice-script-builder";
import { applyVoicePerformance } from "@/lib/studio-voice-performance";

export type ElevenLabsVoiceSettings = {
  stability: number;
  similarity_boost: number;
  style?: number;
  use_speaker_boost?: boolean;
  speed?: number;
};

export const DEFAULT_TTS_MODEL = "eleven_multilingual_v2";

export const KNOWN_TTS_MODELS = [
  "eleven_multilingual_v2",
  "eleven_v3",
  "eleven_v4",
] as const;

export type KnownTtsModel = (typeof KNOWN_TTS_MODELS)[number];

/**
 * Next expressive generation uses v4. The account describes it as the most
 * emotive model and lists Dutch plus Jamaican Creole. v3 is the previous
 * generation. No paid v4 performance has been generated, so an omitted model
 * stays on multilingual v2.
 */
export const RECOMMENDED_EXPRESSIVE_TTS_MODEL: KnownTtsModel = "eleven_v4";

const DIRECTION_TAG = /\[(?:whispers?|laughs?|pause|excited|sarcastic|sighs?|breath)\]/gi;

/** An omitted model stays on v2. An explicit unknown model is refused instead of rewritten. */
export function resolveTtsModel(
  requested?: string | null
): { ok: true; modelId: KnownTtsModel; explicit: boolean } | { ok: false; reason: "unsupported_tts_model" } {
  const raw = requested?.trim() ?? "";
  if (!raw) return { ok: true, modelId: DEFAULT_TTS_MODEL, explicit: false };
  if ((KNOWN_TTS_MODELS as readonly string[]).includes(raw)) {
    return { ok: true, modelId: raw as KnownTtsModel, explicit: true };
  }
  return { ok: false, reason: "unsupported_tts_model" };
}

export function speechTextForModel(text: string, modelId: string): string {
  if (modelId === DEFAULT_TTS_MODEL) {
    return text.replace(DIRECTION_TAG, " ").replace(/\s{2,}/g, " ").trim();
  }
  return text;
}

const UNSENT_DIRECTION = [
  "pauseAfterMs",
  "relativeSpeed",
  "emotionProfile",
  "speakingPaceWpm",
] as const;

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * v2 sends the settings that model accepts.
 * v3 still quantizes stability, and that quantization is reported.
 * v4 sends continuous stability and similarity only. Style, speed and
 * speaker boost are omitted because the current model page does not accept them.
 */
export function settingsForModel(
  modelId: string,
  preset: StudioVoiceProfilePreset
): {
  settings: ElevenLabsVoiceSettings;
  stabilityQuantized: boolean;
  sent: string[];
  ignored: string[];
} {
  if (modelId === "eleven_v4") {
    return {
      settings: {
        stability: clampUnit(preset.stability),
        similarity_boost: clampUnit(preset.similarity),
      },
      stabilityQuantized: false,
      sent: ["stability", "similarity_boost"],
      ignored: ["style", "speed", "use_speaker_boost", ...UNSENT_DIRECTION],
    };
  }
  if (modelId === "eleven_v3") {
    const stability = preset.stability >= 0.75 ? 1 : preset.stability <= 0.35 ? 0 : 0.5;
    return {
      settings: { stability, similarity_boost: clampUnit(preset.similarity) },
      stabilityQuantized: stability !== preset.stability,
      sent: ["stability", "similarity_boost"],
      ignored: ["style", "speed", "use_speaker_boost", ...UNSENT_DIRECTION],
    };
  }
  return {
    settings: {
      stability: clampUnit(preset.stability),
      similarity_boost: clampUnit(preset.similarity),
      style: clampUnit(preset.style),
      use_speaker_boost: true,
    },
    stabilityQuantized: false,
    sent: ["stability", "similarity_boost", "style", "use_speaker_boost"],
    ignored: ["speed", ...UNSENT_DIRECTION],
  };
}

export type ElevenLabsVoiceRequest = {
  text: string;
  model_id: string;
  voice_id_recommendation: string;
  language_code: string;
  voice_settings: ElevenLabsVoiceSettings;
  metadata: {
    narrationMode: string;
    voiceProfile: string;
    estimatedCharacters: number;
    expression: {
      sent: string[];
      ignored: string[];
      stabilityQuantized: boolean;
      performance: Array<{ kind: string; control: string; detail: string }>;
    };
  };
};

export type VoiceSettingsValidation =
  | { ok: true }
  | { ok: false; code: string; message: string };

const SUPPORTED_LANGUAGES = new Set(["en", "nl", "de", "fr", "es", "it", "pt"]);

export function validateVoiceSettings(params: {
  voiceEnabled: boolean;
  voiceLanguage: string;
  voiceProfile: string;
  narrationMode: string;
  script: string;
}): VoiceSettingsValidation {
  if (!params.voiceEnabled) {
    return { ok: true };
  }
  const lang = params.voiceLanguage.trim().toLowerCase().slice(0, 2);
  if (!SUPPORTED_LANGUAGES.has(lang)) {
    return { ok: false, code: "UNSUPPORTED_LANGUAGE", message: "Voice language is not supported." };
  }
  const ref = parseVoiceProfileRef(params.voiceProfile);
  if (ref.kind === "preset") {
    normalizeStudioVoiceProfileId(ref.profileId);
  } else if (ref.kind === "clone" || ref.kind === "library") {
    const id = ref.providerVoiceId.trim().toLowerCase();
    if (!id || id === "undefined" || id === "null") {
      return {
        ok: false,
        code: "PROVIDER_VOICE_ID_REQUIRED",
        message: "This voice is not available.",
      };
    }
  }
  normalizeStudioNarrationMode(params.narrationMode);
  if (!params.script.trim()) {
    return { ok: false, code: "SCRIPT_REQUIRED", message: "Narration script is required when voice is enabled." };
  }
  if (params.script.length > 12_000) {
    return { ok: false, code: "SCRIPT_TOO_LONG", message: "Narration script exceeds planning limit." };
  }
  return { ok: true };
}

export function estimateVoiceCredits(characterCount: number): {
  estimatedCredits: number;
  characters: number;
} {
  const chars = Math.max(0, characterCount);
  const estimatedCredits = Math.max(1, Math.ceil(chars / 500));
  return { estimatedCredits, characters: chars };
}

/** Default ElevenLabs voice IDs per Studio profile (override via ELEVENLABS_VOICE_ID). */
const PROFILE_VOICE_IDS: Record<string, string> = {
  warm_narrator: "21m00Tcm4TlvDq8ikWAM",
  documentary: "ErXwobaYiN019PkySvjV",
  commercial: "EXAVITQu4vr4xnSDxMaL",
  inspirational_founder: "pNInz6obpgDQGcFmaJgB",
  premium_brand: "onwK4e9ZLuTAKqWW03F9",
  educational: "VR6AewLTigWG4xSOukaG",
};

export function resolveElevenLabsVoiceId(voiceProfile: string): string {
  const ref = parseVoiceProfileRef(voiceProfile);
  if (ref.kind === "clone" || ref.kind === "library") {
    if (!ref.providerVoiceId) {
      throw new Error("Provider voice id is required.");
    }
    return ref.providerVoiceId;
  }
  const envDefault = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (envDefault) {
    return envDefault;
  }
  return PROFILE_VOICE_IDS[ref.profileId] ?? PROFILE_VOICE_IDS.warm_narrator;
}

export function estimateMp3DurationSeconds(buffer: Buffer, bitrateKbps = 128): number {
  if (buffer.length <= 0) {
    return 0;
  }
  const bytesPerSecond = (bitrateKbps * 1000) / 8;
  return Math.max(0.5, buffer.length / bytesPerSecond);
}

export type ElevenLabsSynthesisResult = {
  audioBuffer: Buffer;
  durationSeconds: number;
  providerVoiceId: string;
  providerModelId: string;
  characterCount: number;
};

export const ELEVENLABS_VOICE_LIBRARY_ACCESS_DENIED_CODE = "VOICE_LIBRARY_ACCESS_DENIED";

export const ELEVENLABS_VOICE_LIBRARY_ACCESS_DENIED_EN =
  "This voice is visible in the library but cannot be used with the current ElevenLabs access.";

export const ELEVENLABS_VOICE_LIBRARY_ACCESS_DENIED_NL =
  "Deze stem is beschikbaar in de bibliotheek, maar kan niet worden gebruikt met je huidige ElevenLabs-toegang.";

export function isElevenLabsVoiceAccessDenied(status: number, detail: string): boolean {
  const normalized = detail.trim().toLowerCase();
  if (status === 401 || status === 403) {
    return true;
  }
  return (
    normalized.includes("missing_permissions") ||
    normalized.includes("voice_not_found") ||
    normalized.includes("not available") ||
    normalized.includes("subscription") ||
    normalized.includes("quota") ||
    normalized.includes("permission")
  );
}

export class ElevenLabsVoiceAccessDeniedError extends Error {
  readonly code = ELEVENLABS_VOICE_LIBRARY_ACCESS_DENIED_CODE;

  constructor(message = ELEVENLABS_VOICE_LIBRARY_ACCESS_DENIED_EN) {
    super(message);
    this.name = "ElevenLabsVoiceAccessDeniedError";
  }
}

export async function synthesizeElevenLabsSpeech(params: {
  request: ElevenLabsVoiceRequest;
  voiceProfile: string;
}): Promise<ElevenLabsSynthesisResult> {
  const voiceId = resolveElevenLabsVoiceId(params.voiceProfile);
  if (localCreativeFixtureEnabled()) {
    const { spawnSync } = await import("node:child_process");
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "hc-voice-fixture-"));
    const out = join(dir, "voice.m4a");
    const encoded = spawnSync(
      "ffmpeg",
      ["-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=0.6:sample_rate=44100", "-c:a", "aac", out],
      { encoding: "utf8" }
    );
    if (encoded.status !== 0) throw new Error(encoded.stderr || "fixture voice failed");
    return {
      audioBuffer: readFileSync(out),
      durationSeconds: 0.6,
      providerVoiceId: voiceId,
      providerModelId: params.request.model_id,
      characterCount: params.request.metadata.estimatedCharacters,
    };
  }
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is not configured.");
  }
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: params.request.text,
      model_id: params.request.model_id,
      voice_settings: params.request.voice_settings,
      ...(params.request.language_code
        ? { language_code: params.request.language_code }
        : {}),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    if (isElevenLabsVoiceAccessDenied(res.status, detail)) {
      throw new ElevenLabsVoiceAccessDeniedError();
    }
    throw new Error(
      `ElevenLabs TTS failed (${res.status}): ${detail.slice(0, 200) || res.statusText}`
    );
  }
  const arrayBuffer = await res.arrayBuffer();
  const audioBuffer = Buffer.from(arrayBuffer);
  return {
    audioBuffer,
    durationSeconds: estimateMp3DurationSeconds(audioBuffer),
    providerVoiceId: voiceId,
    providerModelId: params.request.model_id,
    characterCount: params.request.metadata.estimatedCharacters,
  };
}

export function buildVoiceRequest(params: {
  script: string;
  voiceProfile: string;
  voiceLanguage: string;
  narrationMode: string;
  preset?: StudioVoiceProfilePreset;
  modelId?: string | null;
  emotion?: string | null;
  pronunciations?: Array<{ spoken: string; audible: string }>;
}): ElevenLabsVoiceRequest {
  const resolved = resolveTtsModel(params.modelId);
  if (!resolved.ok) {
    throw new Error(resolved.reason);
  }
  const preset = params.preset ?? getVoiceProfilePreset(params.voiceProfile);
  const performance = applyVoicePerformance({
    spokenText: params.script,
    modelId: resolved.modelId,
    emotion: params.emotion,
    pronunciations: params.pronunciations,
  });
  const cleaned = cleanVoiceScript(performance.requestText);
  const text = speechTextForModel(cleaned, resolved.modelId);
  const lang = params.voiceLanguage.trim().toLowerCase().slice(0, 2) || "en";
  const planned = settingsForModel(resolved.modelId, preset);
  const hadDirectionTag = DIRECTION_TAG.test(cleaned);
  DIRECTION_TAG.lastIndex = 0;
  const sent = [...planned.sent];
  const ignored = [...planned.ignored];
  if (hadDirectionTag) {
    if (resolved.modelId === DEFAULT_TTS_MODEL) ignored.push("audio_tags");
    else sent.push("audio_tags");
  }

  return {
    text,
    model_id: resolved.modelId,
    voice_id_recommendation: preset.elevenLabsVoiceRecommendation,
    language_code: lang,
    voice_settings: planned.settings,
    metadata: {
      narrationMode: normalizeStudioNarrationMode(params.narrationMode),
      voiceProfile: preset.id,
      estimatedCharacters: text.length,
      expression: {
        sent,
        ignored,
        stabilityQuantized: planned.stabilityQuantized,
        performance: performance.marks,
      },
    },
  };
}
