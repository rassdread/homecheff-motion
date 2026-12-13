import assert from "node:assert/strict";
import test from "node:test";
import {
  DIRECTED_COMEDY_SHOTS,
  DIRECTED_DIALOGUE_PROOF_SHOT,
  directedDialoguePreview,
  lipsyncAllowed,
} from "./studio-directed-comedy";

test("the shared garden reaction is not lip-synced", () => {
  const shared = DIRECTED_COMEDY_SHOTS.find((shot) => shot.id === "shared-discovery");
  assert.ok(shared);
  assert.equal(lipsyncAllowed(shared), false);
  assert.equal(shared.speaker, "both");
});

test("the representative proof is the single-speaker punchline", () => {
  const proof = DIRECTED_COMEDY_SHOTS.find((shot) => shot.id === DIRECTED_DIALOGUE_PROOF_SHOT);
  assert.ok(proof);
  assert.equal(lipsyncAllowed(proof), true);
  assert.equal(proof.speaker, "CHEFF");
});

test("the shared proof preview does not include lip-sync", () => {
  const preview = directedDialoguePreview();
  assert.equal(preview.sharedLipsync, false);
  assert.equal(preview.shotId, "shared-discovery");
  assert.equal(preview.plateHc, 12);
  assert.equal(preview.motionHc, 80);
});

test("the opening is a walk with tops, not a zoom", () => {
  const opening = DIRECTED_COMEDY_SHOTS[0];
  assert.equal(opening.id, "rasta-arrives");
  assert.match(opening.action, /walks in/);
  assert.match(opening.action, /not a potted plant/);
});
