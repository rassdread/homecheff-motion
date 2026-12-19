import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HOMECHEFF_BRAND_VOICE,
  commercialCloseBlocksVisibleSpeech,
  officialHomeCheffBrandVoiceRequest,
  resolveCommercialVoice,
} from "./studio-homecheff-brand-voice";

describe("HomeCheff brand voice", () => {
  it("uses Emma only for HomeCheff commercial closes and never for other customers", () => {
    assert.equal(HOMECHEFF_BRAND_VOICE.voiceId, "9HBoEQ8LqyvVZFYDodnr");
    assert.equal(HOMECHEFF_BRAND_VOICE.modelId, "eleven_v4");
    assert.equal(HOMECHEFF_BRAND_VOICE.settings.stability, 0.55);
    assert.equal(HOMECHEFF_BRAND_VOICE.settings.similarity, 0.8);
    assert.equal(HOMECHEFF_BRAND_VOICE.settings.style, 0.32);
    assert.equal(HOMECHEFF_BRAND_VOICE.settings.speakerBoost, true);
    assert.equal(HOMECHEFF_BRAND_VOICE.settings.speed, 0.99);
    const owner = resolveCommercialVoice({ ownerEmail: "admin@homecheff.eu", commercialClose: true });
    assert.equal(owner.source, "homecheff-official");
    assert.equal(owner.voiceId, HOMECHEFF_BRAND_VOICE.voiceId);
    const other = resolveCommercialVoice({ ownerEmail: "bakker@example.test", commercialClose: true });
    assert.equal(other.source, "none");
    assert.equal(other.voiceId, null);
    const customer = resolveCommercialVoice({
      ownerEmail: "bakker@example.test",
      customerBrandVoiceId: "customer-voice",
      commercialClose: true,
    });
    assert.equal(customer.source, "customer");
    assert.equal(customer.voiceId, "customer-voice");
    assert.equal(commercialCloseBlocksVisibleSpeech({ commercialVoiceSource: "homecheff-official", visibleCharacterSpeaking: true }), true);
    const request = officialHomeCheffBrandVoiceRequest();
    assert.equal(request.voiceSettings.style, 0.32);
    assert.equal(request.voiceSettings.speed, 0.99);
    assert.equal(request.voiceSettings.use_speaker_boost, true);
  });
});
