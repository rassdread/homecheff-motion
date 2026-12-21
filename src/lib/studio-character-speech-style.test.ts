import assert from "node:assert/strict";
import test from "node:test";
import { parseCharacterVoiceProfilesJson } from "./studio-character-voice";
import {
  customerSpeechStyle,
  inferSpeechEmotion,
  parseCharacterSpeechStyle,
  planSpeechDelivery,
  RASTA_SPEECH_STYLE_DRAFT,
  storedDialogueKeepsOriginalSpelling,
} from "./studio-character-speech-style";
import { settingsForModel } from "./elevenlabs-voice";
import { getVoiceProfilePreset } from "./studio-voice-profiles";

test("v4 speech planning keeps stored spelling and uses only supported settings", () => {
  const stored = "Gisteren hingen er nog twintig.";
  const plan = planSpeechDelivery({
    storedText: stored,
    style: { ...RASTA_SPEECH_STYLE_DRAFT, modelId: "eleven_v4" },
    emotion: "surprise",
    conversationPartner: "CHEFF",
  });
  assert.equal(plan.storedText, stored);
  assert.match(plan.generationText, /\[surprised\]/);
  assert.equal(plan.voiceSettings.style, undefined);
  assert.equal(plan.voiceSettings.use_speaker_boost, undefined);
  assert.equal(storedDialogueKeepsOriginalSpelling(stored, plan.generationText), true);
  const v4 = settingsForModel("eleven_v4", getVoiceProfilePreset("warm_narrator"));
  assert.deepEqual(v4.sent, ["stability", "similarity_boost"]);
});

test("emotion changes pause and last-word treatment without rewriting every sentence the same way", () => {
  const surprise = planSpeechDelivery({
    storedText: "Gisteren hingen er nog twintig.",
    style: RASTA_SPEECH_STYLE_DRAFT,
    emotion: "surprise",
  });
  const relaxed = planSpeechDelivery({
    storedText: "M’n kerstballen, man.",
    style: RASTA_SPEECH_STYLE_DRAFT,
    emotion: "relaxed",
  });
  assert.equal(surprise.pauseHint, "thought");
  assert.equal(relaxed.pauseHint, "none");
  assert.notEqual(surprise.generationText, relaxed.generationText);
  assert.equal(inferSpeechEmotion("Wacht, wacht, wacht… hoe dan?"), "surprise");
});

test("customer characters can store a versioned speech style per language", () => {
  const style = customerSpeechStyle({
    voiceId: "voice-baker",
    modelId: "eleven_multilingual_v2",
    pitchSemitones: 1,
    melody: 0.7,
    locked: true,
  });
  const parsed = parseCharacterVoiceProfilesJson({
    nl: { voiceProfile: "library:voice-baker", speechStyle: style },
  });
  assert.equal(parsed.nl?.speechStyle?.voiceId, "voice-baker");
  assert.equal(parsed.nl?.speechStyle?.pitchSemitones, 1);
  assert.equal(parsed.nl?.speechStyle?.locked, true);
  assert.equal(parseCharacterSpeechStyle({ voiceId: "voice-baker", intensity: 4 })?.intensity, 1);
});

test("Rasta variant E is the locked official speech profile", () => {
  assert.equal(RASTA_SPEECH_STYLE_DRAFT.voiceId, "dhwafD61uVd8h85wAZSE");
  assert.equal(RASTA_SPEECH_STYLE_DRAFT.modelId, "eleven_v4");
  assert.equal(RASTA_SPEECH_STYLE_DRAFT.pitchSemitones, 1);
  assert.equal(RASTA_SPEECH_STYLE_DRAFT.locked, true);
  assert.equal(RASTA_SPEECH_STYLE_DRAFT.ownerChoicePending, false);
});
