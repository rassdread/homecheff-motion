import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  maxProviderUsdForLockedHc,
  quoteLockedMusicCharge,
  quoteLockedSpeechCharge,
  worstGrossEurPerHc,
} from "@/lib/elevenlabs-audio-pricing";
import { buildVoiceRequest } from "@/lib/elevenlabs-voice";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

const voiceInput = {
  script: "GROWN [laughs] mon ami.",
  voiceProfile: "warm_narrator",
  voiceLanguage: "nl",
  narrationMode: "commercial",
};

describe("elevenlabs audio price and voice controls", () => {
  it("keeps the locked HC prices and refuses a request they do not cover", () => {
    assert.equal(worstGrossEurPerHc(), 4.99 / 250);
    const shortVoice = quoteLockedSpeechCharge({
      characterCount: 400,
      modelId: "eleven_multilingual_v2",
    });
    assert.equal(shortVoice.chargeHc, STUDIO_NL_HC_ACTION_TARGETS.voice_generation);
    assert.equal(shortVoice.netTariff, "not_activated");
    assert.equal(shortVoice.platformRedistribution, "not_granted");
    const longVoice = quoteLockedSpeechCharge({
      characterCount: 2000,
      modelId: "eleven_v4",
      variants: 1,
    });
    assert.equal(longVoice.chargeHc, null);
    assert.equal(longVoice.decision, "locked_price_below_variable_cost");
    assert.ok(longVoice.providerUsd > maxProviderUsdForLockedHc(8));

    const halfMinute = quoteLockedMusicCharge({ durationSeconds: 30, variants: 1 });
    assert.equal(halfMinute.providerUsd, 0.075);
    assert.equal(halfMinute.chargeHc, 22);
    const fullMinute = quoteLockedMusicCharge({ durationSeconds: 60, variants: 1 });
    assert.equal(fullMinute.chargeHc, null);
    assert.equal(quoteLockedMusicCharge({ durationSeconds: 30, finetune: true }).chargeHc, null);
  });

  it("sends only the controls each speech model accepts, and preview matches the final request", () => {
    const legacy = buildVoiceRequest(voiceInput);
    const preview = buildVoiceRequest({ ...voiceInput, modelId: null });
    assert.equal(legacy.model_id, preview.model_id);
    assert.deepEqual(legacy.voice_settings, preview.voice_settings);
    assert.equal(legacy.text.includes("[laughs]"), false);
    assert.ok(legacy.metadata.expression.ignored.includes("audio_tags"));
    assert.ok(legacy.metadata.expression.ignored.includes("relativeSpeed"));
    assert.equal(legacy.voice_settings.use_speaker_boost, true);

    const current = buildVoiceRequest({ ...voiceInput, modelId: "eleven_v4" });
    assert.equal(current.model_id, "eleven_v4");
    assert.equal(current.voice_settings.style, undefined);
    assert.equal("speed" in current.voice_settings, false);
    assert.equal(current.voice_settings.stability, 0.55);
    assert.match(current.text, /\[laughs\]/);
    assert.ok(current.metadata.expression.sent.includes("audio_tags"));
    assert.ok(current.metadata.expression.ignored.includes("speed"));

    const previous = buildVoiceRequest({ ...voiceInput, modelId: "eleven_v3" });
    assert.equal(previous.voice_settings.stability, 0.5);
    assert.equal(previous.metadata.expression.stabilityQuantized, true);
    assert.equal(previous.voice_settings.style, undefined);
  });
});
