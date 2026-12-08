import assert from "node:assert/strict";
import test from "node:test";
import { adminProviderCostMetadata } from "./admin-billing-exemption";
import { combineStorageRecords, DECIMAL_GB_BYTES, evaluateStudioStorageQuota } from "./studio-storage-quota";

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

test("does not treat an unknown file size as zero and counts one physical file once", () => {
  const combined = combineStorageRecords([
    { storageKey: "video/a.mp4", bytes: null, measureUrl: "https://blob.example/video/a.mp4" },
    { storageKey: "video/a.mp4", bytes: 500, measureUrl: "https://blob.example/video/a.mp4" },
    { storageKey: "px4a-export/temp.mp4", bytes: 900, temporary: true },
    { storageKey: "audio/missing.mp3", bytes: null },
  ]);
  assert.equal(combined.permanentBytes, 500);
  assert.equal(combined.unresolvedCount, 1);
});

test("a confirmed missing remote file does not count as zero and does not block", () => {
  const combined = combineStorageRecords([
    { storageKey: "video/gone.mp4", bytes: null },
    { storageKey: "video/gone.mp4", bytes: null, confirmedAbsent: true },
  ]);
  assert.equal(combined.permanentBytes, 0);
  assert.equal(combined.unresolvedCount, 0);
  assert.equal(
    evaluateStudioStorageQuota({
      planId: "free",
      usedBytes: combined.permanentBytes,
      additionalBytes: 100,
      unresolvedCount: combined.unresolvedCount,
    }).allowed,
    true
  );
});

test("two holds cannot use the same remaining bytes", () => {
  const first = evaluateStudioStorageQuota({
    planId: "free",
    usedBytes: DECIMAL_GB_BYTES - 100,
    reservedBytes: 0,
    additionalBytes: 80,
  });
  assert.equal(first.allowed, true);
  const second = evaluateStudioStorageQuota({
    planId: "free",
    usedBytes: DECIMAL_GB_BYTES - 100,
    reservedBytes: 80,
    additionalBytes: 80,
  });
  assert.equal(second.allowed, false);
  assert.equal(second.code, "STORAGE_QUOTA_EXCEEDED");
});

test("records admin provider cost without a user charge", () => {
  assert.deepEqual(adminProviderCostMetadata(true), {
    userChargeCredits: 0,
    billingExemption: "ADMIN",
    currency: "USD",
  });
  assert.deepEqual(adminProviderCostMetadata(false), {});
});
