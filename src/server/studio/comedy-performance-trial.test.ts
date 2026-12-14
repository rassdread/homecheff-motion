import assert from "node:assert/strict";
import test from "node:test";
import { trialSpeechRequest } from "./comedy-performance-trial";

test("the punchline trial keeps the approved words and lets the shared builder drop v3 style", () => {
  const speech = trialSpeechRequest("cheff-punchline", "eleven_v3");
  assert.equal(speech.spokenText, "GROWN, mon ami. Niet blowen!");
  assert.match(speech.requestText, /GROWN, mon ami… \[sarcastic\] Niet blowen!/);
  assert.equal(speech.modelId, "eleven_v3");
  assert.equal(speech.speaker, "CHEFF");
  assert.equal("style" in speech.voiceSettings, false);
  assert.equal(speech.voiceSettings.stability, 0.5);
});

test("a pronunciation spelling changes only the provider request", () => {
  const speech = trialSpeechRequest("cheff-punchline", "eleven_v3", [{ spoken: "blowen", audible: "blown" }]);
  assert.equal(speech.spokenText, "GROWN, mon ami. Niet blowen!");
  assert.match(speech.requestText, /Niet blown!/);
  assert.equal(speech.requestText.includes("blowen"), false);
  assert.equal(speech.spokenText.includes("blown"), false);
});

test("the question trial keeps the approved words and lets the shared builder drop v4 style", () => {
  const speech = trialSpeechRequest("rasta-grown", "eleven_v4");
  assert.equal(speech.spokenText, "Maar brother, het heet toch GROWN?");
  assert.equal(speech.requestText, speech.spokenText);
  assert.equal(speech.modelId, "eleven_v4");
  assert.equal("style" in speech.voiceSettings, false);
  assert.equal("use_speaker_boost" in speech.voiceSettings, false);
});
