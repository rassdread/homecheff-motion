import assert from "node:assert/strict";
import test from "node:test";
import { faceMayBeEdited, listenerStaysUntouched, roundTripError } from "@/server/facial/face-round-trip";

test("a face is edited only when its own template still matches", () => {
  assert.equal(faceMayBeEdited({ characterId: "rasta", templateId: "rasta", score: 0.8, minimumScore: 0.55 }), true);
  assert.equal(faceMayBeEdited({ characterId: "rasta", templateId: "cheff", score: 0.9, minimumScore: 0.55 }), false);
  assert.equal(faceMayBeEdited({ characterId: "cheff", templateId: "cheff", score: 0.2, minimumScore: 0.55 }), false);
});

test("the listener is not driven by the speaker, and silence touches neither mouth", () => {
  assert.equal(listenerStaysUntouched({ characterId: "cheff", speakerId: "rasta" }), true);
  assert.equal(listenerStaysUntouched({ characterId: "rasta", speakerId: "rasta" }), false);
  assert.equal(listenerStaysUntouched({ characterId: "cheff", speakerId: null }), true);
});

test("an exact round trip has no error and a shifted paste does", () => {
  assert.equal(roundTripError([10, 20, 30], [10, 20, 30]), 0);
  assert.ok(roundTripError([10, 20, 30], [18, 20, 30]) > 2);
});
