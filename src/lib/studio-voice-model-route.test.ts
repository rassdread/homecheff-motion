import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildVoiceRequest } from "@/lib/elevenlabs-voice";
import { CHEFF_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { resolveVoiceModelRoute } from "@/lib/studio-voice-model-route";
import { applyVoicePerformance } from "@/lib/studio-voice-performance";

const PUNCHLINE = "GROWN, mon ami. Niet blowen!";

describe("voice model routing", () => {
  it("keeps an omitted or approved-character choice on v2 and refuses an unknown model", () => {
    const previous = process.env.STUDIO_EXPRESSIVE_TTS_ROUTING;
    delete process.env.STUDIO_EXPRESSIVE_TTS_ROUTING;
    const omitted = resolveVoiceModelRoute({
      textLength: 40,
      production: "expressive_dialogue",
    });
    assert.equal(omitted.ok, true);
    if (!omitted.ok) return;
    assert.equal(omitted.modelId, "eleven_multilingual_v2");
    assert.equal(omitted.source, "historical_default");
    assert.equal(omitted.automaticSwitchApplied, false);
    assert.equal(omitted.recommendedModelId, "eleven_v4");
    assert.equal(omitted.creativePerformance, "approved_v2");

    const locked = resolveVoiceModelRoute({
      characterId: CHEFF_CHARACTER_ID,
      voiceId: "some-other-voice",
      voiceLocked: true,
      textLength: 40,
      production: "expressive_dialogue",
    });
    assert.equal(locked.ok && locked.modelId, "eleven_multilingual_v2");
    assert.equal(locked.ok && locked.voiceId, "qbcUCuBjo1M1zPB7flaB");
    assert.equal(locked.ok && locked.source, "character_reference");

    const explicit = resolveVoiceModelRoute({
      requestedModelId: "eleven_v4",
      characterId: CHEFF_CHARACTER_ID,
      voiceId: "qbcUCuBjo1M1zPB7flaB",
      textLength: 40,
    });
    assert.equal(explicit.ok && explicit.modelId, "eleven_v4");
    assert.equal(explicit.ok && explicit.voiceId, "qbcUCuBjo1M1zPB7flaB");
    assert.equal(explicit.ok && explicit.creativePerformance, "unverified");

    const unknown = resolveVoiceModelRoute({
      requestedModelId: "eleven_flash_v2_5",
      textLength: 20,
    });
    assert.deepEqual(unknown, { ok: false, reason: "unsupported_tts_model", modelId: "eleven_flash_v2_5" });

    const tooLong = resolveVoiceModelRoute({
      requestedModelId: "eleven_v3",
      textLength: 5001,
    });
    assert.equal(tooLong.ok, false);
    if (!tooLong.ok) assert.equal(tooLong.reason, "text_exceeds_model_limit");

    if (previous == null) delete process.env.STUDIO_EXPRESSIVE_TTS_ROUTING;
    else process.env.STUDIO_EXPRESSIVE_TTS_ROUTING = previous;
  });

  it("puts the punchline direction into model instructions and keeps it out of the spoken line", () => {
    const preview = buildVoiceRequest({
      script: PUNCHLINE,
      voiceProfile: "library:qbcUCuBjo1M1zPB7flaB",
      voiceLanguage: "nl",
      narrationMode: "commercial",
    });
    const finalRequest = buildVoiceRequest({
      script: PUNCHLINE,
      voiceProfile: "library:qbcUCuBjo1M1zPB7flaB",
      voiceLanguage: "nl",
      narrationMode: "commercial",
      modelId: "eleven_multilingual_v2",
    });
    assert.equal(preview.model_id, finalRequest.model_id);
    assert.equal(preview.text, finalRequest.text);
    assert.match(preview.text, /<break time="0\.3s" \/>/);
    assert.equal(preview.text.includes("nadrukkelijk"), false);
    assert.equal(preview.text.includes("["), false);

    const expressive = applyVoicePerformance({
      spokenText: PUNCHLINE,
      modelId: "eleven_v4",
    });
    assert.equal(expressive.spokenText, PUNCHLINE);
    assert.match(expressive.requestText, /GROWN, mon ami… \[sarcastic\] Niet blowen!/);
    assert.equal(expressive.spokenText.includes("["), false);
    assert.ok(expressive.marks.some((mark) => mark.control === "relativeSpeed" && mark.kind === "unsupported"));
  });
});
