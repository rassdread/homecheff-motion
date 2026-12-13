import assert from "node:assert/strict";
import test from "node:test";
import { trialSpeechRequest } from "./comedy-performance-trial";

test("the punchline trial keeps the approved words and uses documented v3 direction", () => {
  const speech = trialSpeechRequest("cheff-punchline", "eleven_v3");
  assert.equal(speech.spokenText, "GROWN, mon ami. Niet blowen!");
  assert.match(speech.requestText, /GROWN, mon ami… \[sarcastic\] Niet blowen!/);
  assert.equal(speech.speaker, "CHEFF");
});

test("the question trial keeps brother and adds the documented curious tag", () => {
  const speech = trialSpeechRequest("rasta-grown", "eleven_v4");
  assert.equal(speech.spokenText, "Maar brother, het heet toch GROWN?");
  assert.match(speech.requestText, /^\[curious\] Maar brother, het heet toch GROWN\?$/);
});
