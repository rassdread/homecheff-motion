import assert from "node:assert/strict";
import test from "node:test";
import { listenerOpenness, mouthForOpenness, referenceMouths, speakerOwnsInterval } from "@/server/facial/held-out-mouth-library";

test("a test interval cannot supply its own mouth reference", () => {
  const references = referenceMouths({
    candidates: [
      { id: "early", timeSeconds: 17.8, openness: 0.2 },
      { id: "held-out", timeSeconds: 19.4, openness: 0.9 },
      { id: "late", timeSeconds: 20.2, openness: 0.4 },
    ],
    testStart: 19.2,
    testEnd: 20.0,
  });
  assert.deepEqual(references.map((item) => item.id), ["early", "late"]);
  assert.equal(mouthForOpenness(references, 1)?.id, "late");
});

test("the listener does not inherit the speaker mouth and the other character is not the speaker", () => {
  assert.deepEqual(listenerOpenness([0.2, 0.8, 0.1], 3), [0, 0, 0]);
  assert.equal(speakerOwnsInterval({ characterId: "rasta", speakerId: "cheff" }), false);
  assert.equal(speakerOwnsInterval({ characterId: "cheff", speakerId: "cheff" }), true);
});
