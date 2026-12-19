import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchOutfitPreset } from "@/lib/studio-character-identity-prefill-matching";
import {
  applyApprovedDialoguePersonality,
  approvedVoiceForCharacter,
  CHEFF_CHARACTER_ID,
  CHEFF_PUNCHLINE_DELIVERY,
  deliveryIsSilentDirection,
  DESIGNER_CHARACTER_ID,
  RASTA_CHARACTER_ID,
  SERGIO_CHARACTER_ID,
} from "@/lib/studio-approved-character-voices";
import { buildVoiceRequest, RECOMMENDED_EXPRESSIVE_TTS_MODEL, resolveTtsModel } from "@/lib/elevenlabs-voice";

describe("approved character voices", () => {
  it("keeps Victor, Donovan, Lucy and Sergio on their approved voices", () => {
    assert.equal(approvedVoiceForCharacter(CHEFF_CHARACTER_ID)?.voiceId, "qbcUCuBjo1M1zPB7flaB");
    assert.equal(approvedVoiceForCharacter(RASTA_CHARACTER_ID)?.voiceId, "GLpuYaUYNnusyOVvP3PM");
    assert.equal(approvedVoiceForCharacter(DESIGNER_CHARACTER_ID)?.voiceId, "Bh4tkGuEEIADxUACafG5");
    assert.equal(approvedVoiceForCharacter(SERGIO_CHARACTER_ID)?.voiceId, "1c1Hg7vr1SSa6iuEnDTU");
  });

  it("uses brother for Rasta only", () => {
    assert.equal(
      applyApprovedDialoguePersonality(RASTA_CHARACTER_ID, "Kijk broer, alles zelf gekweekt!"),
      "Kijk brother, alles zelf gekweekt!"
    );
    assert.equal(
      applyApprovedDialoguePersonality(RASTA_CHARACTER_ID, "Oké Broer, tomaatjes dan!"),
      "Oké Brother, tomaatjes dan!"
    );
    assert.equal(
      applyApprovedDialoguePersonality(CHEFF_CHARACTER_ID, "Kijk broer."),
      "Kijk broer."
    );
  });

  it("does not put the punchline delivery into spoken text", () => {
    assert.equal(deliveryIsSilentDirection(CHEFF_PUNCHLINE_DELIVERY), true);
    assert.equal(CHEFF_PUNCHLINE_DELIVERY.some((part) => part.text === "Niet blowen"), true);
  });

  it("does not give another character a chef outfit because the brief says HomeCheff", () => {
    assert.equal(matchOutfitPreset("a local maker for homecheff"), "");
  });

  it("refuses an unknown speech model instead of rewriting it to v2", () => {
    assert.equal(RECOMMENDED_EXPRESSIVE_TTS_MODEL, "eleven_v4");
    assert.equal(resolveTtsModel(null).ok && resolveTtsModel(null).modelId, "eleven_multilingual_v2");
    assert.equal(resolveTtsModel("eleven_v4").ok && resolveTtsModel("eleven_v4").modelId, "eleven_v4");
    assert.deepEqual(resolveTtsModel("eleven_turbo_v2_5"), { ok: false, reason: "unsupported_tts_model" });
    assert.throws(() =>
      buildVoiceRequest({
        script: "GROWN, mon ami.",
        voiceProfile: "library:qbcUCuBjo1M1zPB7flaB",
        voiceLanguage: "nl",
        narrationMode: "commercial",
        modelId: "not-a-model",
      })
    );
    const expressive = buildVoiceRequest({
      script: "GROWN [laughs] mon ami.",
      voiceProfile: "library:qbcUCuBjo1M1zPB7flaB",
      voiceLanguage: "nl",
      narrationMode: "commercial",
      modelId: "eleven_v3",
    });
    assert.equal(expressive.model_id, "eleven_v3");
    assert.equal(expressive.voice_settings.style, undefined);
    assert.match(expressive.text, /\[laughs\]/);
    const legacy = buildVoiceRequest({
      script: "GROWN [laughs] mon ami.",
      voiceProfile: "warm_narrator",
      voiceLanguage: "nl",
      narrationMode: "narrator",
    });
    assert.equal(legacy.model_id, "eleven_multilingual_v2");
    assert.equal(legacy.text.includes("[laughs]"), false);
  });
});
