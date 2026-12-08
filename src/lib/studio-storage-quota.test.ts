import assert from "node:assert/strict";
import test from "node:test";
import { adminProviderCostMetadata } from "./admin-billing-exemption";
import { DECIMAL_GB_BYTES, evaluateStudioStorageQuota } from "./studio-storage-quota";

test("enforces the existing decimal GB plan caps", () => {
  assert.equal(evaluateStudioStorageQuota({ planId: "free", usedBytes: 0, additionalBytes: DECIMAL_GB_BYTES }).allowed, true);
  assert.equal(
    evaluateStudioStorageQuota({ planId: "free", usedBytes: DECIMAL_GB_BYTES, additionalBytes: 1 }).code,
    "STORAGE_QUOTA_EXCEEDED"
  );
  assert.equal(
    evaluateStudioStorageQuota({ planId: "creator", usedBytes: 5 * DECIMAL_GB_BYTES, additionalBytes: 1 }).allowed,
    false
  );
  assert.equal(
    evaluateStudioStorageQuota({ planId: "pro", usedBytes: 25 * DECIMAL_GB_BYTES - 1, additionalBytes: 1 }).allowed,
    true
  );
  assert.equal(
    evaluateStudioStorageQuota({ planId: "studio", usedBytes: 100 * DECIMAL_GB_BYTES, additionalBytes: 1 }).allowed,
    false
  );
});

test("keeps existing files readable when the account is already over the cap", () => {
  const over = evaluateStudioStorageQuota({
    planId: "free",
    usedBytes: 2 * DECIMAL_GB_BYTES,
    additionalBytes: 0,
  });
  assert.equal(over.allowed, true);
  assert.ok((over.percentUsed ?? 0) > 100);
  assert.equal(
    evaluateStudioStorageQuota({ planId: "free", usedBytes: 2 * DECIMAL_GB_BYTES, additionalBytes: 1 }).allowed,
    false
  );
});

test("does not cap the existing enterprise plan", () => {
  const decision = evaluateStudioStorageQuota({
    planId: "enterprise",
    usedBytes: 500 * DECIMAL_GB_BYTES,
    additionalBytes: DECIMAL_GB_BYTES,
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.limitBytes, null);
});

test("records admin provider cost without a user charge", () => {
  assert.deepEqual(adminProviderCostMetadata(true), {
    userChargeCredits: 0,
    billingExemption: "ADMIN",
    currency: "USD",
  });
  assert.deepEqual(adminProviderCostMetadata(false), {});
});
