import assert from "node:assert/strict";
import test from "node:test";
import { musicGainAt, type MusicCue } from "@/lib/studio-2-music-curve";

const bakery: MusicCue[] = [
  { at: 0, until: 4, gain: 0.2 },
  { at: 4, until: 7, gain: 0 },
  { at: 7, until: 12, gain: 0.1 },
];

test("a music curve belongs to the cues it is given", () => {
  assert.equal(musicGainAt(bakery, 1), 0.2);
  assert.equal(musicGainAt(bakery, 5), 0);
  assert.equal(musicGainAt(bakery, 9), 0.1);
  assert.equal(musicGainAt(bakery, 20), 0);
  assert.equal(JSON.stringify(bakery).includes("Sergio"), false);
});
