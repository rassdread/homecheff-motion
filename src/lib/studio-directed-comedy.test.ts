import assert from "node:assert/strict";
import test from "node:test";
import {
  DIRECTED_COMEDY_SHOTS,
  DIRECTED_DIALOGUE_PROOF_SHOT,
  directedDialoguePreview,
  lipsyncDrive,
  speakingProofCuts,
} from "./studio-directed-comedy";

test("the shared garden line is a speaking scene with one face driven at a time", () => {
  const shared = DIRECTED_COMEDY_SHOTS.find((shot) => shot.id === "shared-discovery");
  assert.ok(shared);
  assert.equal(shared.speaker, "both");
  assert.equal(lipsyncDrive(shared), "directed_speaker");
  assert.match(shared.action, /Rasta speaks/);
  assert.match(shared.action, /CHEFF speaks/);
});

test("the punchline stays a directed speaker shot", () => {
  const proof = DIRECTED_COMEDY_SHOTS.find((shot) => shot.id === DIRECTED_DIALOGUE_PROOF_SHOT);
  assert.ok(proof);
  assert.equal(lipsyncDrive(proof), "directed_speaker");
  assert.equal(proof.speaker, "CHEFF");
});

test("the speaking proof uses two lip-sync passes and does not use Sonic", () => {
  const preview = directedDialoguePreview();
  assert.equal(preview.sonic, false);
  assert.equal(preview.lipsyncPasses, 2);
  assert.equal(preview.lipsyncHcEach, 100);
  assert.equal(preview.plateHc, 12);
  assert.equal(preview.motionHc, 80);
  assert.equal(preview.sfxPasses, 2);
  assert.equal(preview.sfxHcEach, 11);
});

test("speech cuts leave a reaction hold between the two stored lines", () => {
  const cuts = speakingProofCuts({ rastaSeconds: 2.5, cheffSeconds: 2.6 });
  assert.equal(cuts.rasta.start, 0);
  assert.equal(cuts.rasta.end, 2.5);
  assert.equal(cuts.hold.start, 2.5);
  assert.equal(cuts.hold.end, 3.3);
  assert.equal(cuts.cheff.start, 3.3);
  assert.ok(cuts.motionSeconds >= cuts.cheff.end);
});

test("the opening is a walk with tops, not a zoom", () => {
  const opening = DIRECTED_COMEDY_SHOTS[0];
  assert.equal(opening.id, "rasta-arrives");
  assert.equal(lipsyncDrive(opening), "none");
  assert.match(opening.action, /walks in/);
  assert.match(opening.action, /not a potted plant/);
});
