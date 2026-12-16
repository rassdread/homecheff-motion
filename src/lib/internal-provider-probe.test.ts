import assert from "node:assert/strict";
import test from "node:test";
import {
  PROPOSED_CHEFF_PROBE_BUDGET_USD,
  resetInternalProviderProbes,
  runInternalProviderProbe,
  type InternalProbeInput,
} from "@/lib/internal-provider-probe";
import { LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";

const probe: InternalProbeInput = {
  actorRole: "owner",
  operation: "image_edit",
  model: LIVE_IMAGE_MODEL,
  sourceAssetId: "cheff-isolate-frame-001",
  maxProviderUsd: PROPOSED_CHEFF_PROBE_BUDGET_USD,
  maxRequests: 1,
  idempotencyKey: "cheff-probe-1",
  approved: true,
};

test("an internal probe runs once for an owner and never calls the executor twice", () => {
  resetInternalProviderProbes();
  let calls = 0;
  const first = runInternalProviderProbe(probe, () => {
    calls += 1;
    return { providerUsd: 0.04 };
  });
  const second = runInternalProviderProbe(probe, () => {
    calls += 1;
    return { providerUsd: 0.04 };
  });
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  if (!second.ok) assert.equal(second.reason, "duplicate");
  assert.equal(calls, 1);
});

test("a customer and an unapproved owner cannot run the probe", () => {
  resetInternalProviderProbes();
  const customer = runInternalProviderProbe({ ...probe, actorRole: "user", idempotencyKey: "customer" }, () => {
    throw new Error("must not execute");
  });
  const unapproved = runInternalProviderProbe({ ...probe, approved: false, idempotencyKey: "wait" }, () => {
    throw new Error("must not execute");
  });
  assert.equal(customer.ok, false);
  assert.equal(unapproved.ok, false);
});

test("a probe over the cap is recorded and not retried", () => {
  resetInternalProviderProbes();
  const over = runInternalProviderProbe({ ...probe, idempotencyKey: "over" }, () => ({ providerUsd: 1 }));
  const again = runInternalProviderProbe({ ...probe, idempotencyKey: "over" }, () => ({ providerUsd: 0.01 }));
  assert.equal(over.ok, false);
  if (!over.ok) assert.equal(over.reason, "over_budget_no_retry");
  assert.equal(again.ok, false);
});
