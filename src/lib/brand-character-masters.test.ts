import assert from "node:assert/strict";
import test from "node:test";
import { brandMasterRequests } from "./brand-character-masters";

test("the first two brand masters are source edits and are not booked as image generation", () => {
  const plan = brandMasterRequests();
  assert.equal(plan.outfitLocked, false);
  assert.equal(plan.commercial.quotedAction, "image_edit");
  assert.equal(plan.commercial.reservationAction, "image_edit");
  assert.equal(plan.commercial.executable, false);
  assert.equal(plan.cheff.model, "gpt-image-2.6-sunburst");
  assert.equal(plan.cheff.booksAsImageGeneration, false);
  assert.equal(plan.cheff.customerHc, null);
  assert.match(plan.cheff.prompt, /closed mouth/);
  assert.match(plan.rasta.prompt, /Remove every chef hat/);
  assert.equal(plan.rasta.executable, false);
});
