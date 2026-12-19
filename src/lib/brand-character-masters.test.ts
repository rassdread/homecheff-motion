import assert from "node:assert/strict";
import test from "node:test";
import { brandMasterRequests } from "./brand-character-masters";

test("the two brand masters edit the library stills and stay unpriced", () => {
  const plan = brandMasterRequests();
  assert.equal(plan.commercial.quotedAction, "image_edit");
  assert.equal(plan.commercial.reservationAction, "image_edit");
  assert.equal(plan.commercial.executable, false);
  assert.equal(plan.cheff.model, "gpt-image-2.6-sunburst");
  assert.equal(plan.cheff.size, "1536x2304");
  assert.equal(plan.cheff.quality, "max");
  assert.equal(plan.cheff.sourceFile, "f4n-cheff-original.png");
  assert.match(plan.cheff.prompt, /No thumbs-up/);
  assert.match(plan.cheff.prompt, /closed mouth/);
  assert.equal(plan.rasta.sourceFile, "f4n-rasta-original.png");
  assert.match(plan.rasta.prompt, /chef-hat pin/);
  assert.match(plan.rasta.prompt, /long natural dreadlocks/);
  assert.equal(plan.rasta.booksAsImageGeneration, false);
  assert.equal(plan.spendCapUsd, 2);
});
