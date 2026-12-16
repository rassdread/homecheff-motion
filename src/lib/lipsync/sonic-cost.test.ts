import assert from "node:assert/strict";
import test from "node:test";
import { sonicHardwareReconstruction } from "@/lib/lipsync/sonic-cost";

test("the rounded 261-second hypothesis is not the measured hardware product", () => {
  const cost = sonicHardwareReconstruction();
  assert.equal(cost.jobs, 6);
  assert.equal(cost.invoicedUsd, null);
  assert.equal(cost.hypothesisMatches, false);
  assert.ok(cost.predictSeconds > 261 && cost.predictSeconds < 262);
  assert.ok(cost.calculatedUsd > 0.36 && cost.calculatedUsd < 0.37);
});
