import assert from "node:assert/strict";
import test from "node:test";
import { adminProviderCostMetadata } from "./admin-billing-exemption";
import {
  bytesForStorageIntent,
  isOutsideStudioUserQuota,
  isPlaybackRouteKey,
  classifyRemoteStorageProbe,
  combineStorageRecords,
  DECIMAL_GB_BYTES,
  evaluateStudioStorageQuota,
} from "./studio-storage-quota";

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

test("http 403 does not mark a file absent unless blob metadata says it is gone", () => {
  assert.equal(classifyRemoteStorageProbe({ httpStatus: 403, contentLength: 110, blob: "unknown" }).kind, "unknown");
  assert.equal(classifyRemoteStorageProbe({ httpStatus: 403, contentLength: null, blob: "absent" }).kind, "absent");
  assert.deepEqual(
    classifyRemoteStorageProbe({ httpStatus: 403, contentLength: null, blob: "bytes", blobBytes: 4096 }),
    { kind: "bytes", bytes: 4096 }
  );
  assert.equal(classifyRemoteStorageProbe({ httpStatus: 404, contentLength: null, blob: "unknown" }).kind, "absent");
  assert.equal(classifyRemoteStorageProbe({ httpStatus: 503, contentLength: null, blob: "unknown" }).kind, "unknown");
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

test("marketplace video and the shared music catalog are not Studio quota", () => {
  assert.equal(isOutsideStudioUserQuota("marketplace-video/job/canonical.mp4"), true);
  assert.equal(isOutsideStudioUserQuota("music/master/track.mp3"), true);
  assert.equal(isOutsideStudioUserQuota("music/preview/track.mp3"), true);
  assert.equal(isOutsideStudioUserQuota("studio/voice-previews/manifest.json"), true);
  assert.equal(isOutsideStudioUserQuota("showcase/hero/item.jpg"), true);
  assert.equal(isOutsideStudioUserQuota("studio/user/scene.png"), false);
  const usage = combineStorageRecords([
    { storageKey: "marketplace-video/job/canonical.mp4", bytes: 5_000_000 },
    { storageKey: "music/master/track.mp3", bytes: 2_000_000 },
    { storageKey: "studio/user/scene.png", bytes: 1000 },
  ]);
  assert.equal(usage.permanentBytes, 1000);
});

test("a playback route is not an unresolved stored file", () => {
  assert.equal(isPlaybackRouteKey("/api/studio/creative-production/media?projectId=1"), true);
  const usage = combineStorageRecords([
    { storageKey: "/api/studio/creative-production/media?projectId=1&version=1", bytes: null },
    { storageKey: "studio/user/photo.jpg", bytes: 120000 },
  ]);
  assert.equal(usage.unresolvedCount, 0);
  assert.equal(usage.permanentBytes, 120000);
  const decision = evaluateStudioStorageQuota({
    planId: "free",
    usedBytes: usage.permanentBytes,
    unresolvedCount: usage.unresolvedCount,
    additionalBytes: 200000,
  });
  assert.equal(decision.allowed, true);
});

test("a permanent store must name a positive byte size", () => {
  assert.equal(bytesForStorageIntent({ kind: "none" }), 0);
  assert.equal(bytesForStorageIntent({ kind: "permanent", bytes: 4096.9 }), 4096);
  assert.throws(() => bytesForStorageIntent({ kind: "permanent", bytes: 0 }), /PERMANENT_STORAGE_BYTES_REQUIRED/);
});

test("records admin provider cost without a user charge", () => {
  assert.deepEqual(adminProviderCostMetadata(true), {
    userChargeCredits: 0,
    billingExemption: "ADMIN",
    currency: "USD",
  });
  assert.deepEqual(adminProviderCostMetadata(false), {});
});
