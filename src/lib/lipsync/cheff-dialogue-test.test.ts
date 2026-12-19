import assert from "node:assert/strict";
import test from "node:test";
import { cheffDialogueCostUsd, cheffDialogueRequest, CHEFF_DIALOGUE_TEST, requestSelectsOnlyCheff } from "./cheff-dialogue-test";

test("the prepared CHEFF request stays under the budget and is not submitted", () => {
  const body = cheffDialogueRequest();
  const cost = cheffDialogueCostUsd();
  assert.equal(body.submitted, false);
  assert.equal(body.model, "sync-3");
  assert.equal(requestSelectsOnlyCheff(body), true);
  assert.equal(cost, 0.3198);
  assert.equal(cost < CHEFF_DIALOGUE_TEST.maximumUsd, true);
  assert.equal(JSON.stringify(body).includes("http"), false);
});
