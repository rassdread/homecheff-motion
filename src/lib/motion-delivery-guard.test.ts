import assert from "node:assert/strict";
import test from "node:test";
import { reviewMotionDelivery, zoomResidual } from "@/lib/motion-delivery-guard";

test("a zoom is not reported as character animation", () => {
  const decision = reviewMotionDelivery({
    role: "motion",
    sourcePresent: true,
    decodable: true,
    durationSeconds: 10,
    exportIncludesSource: true,
    classification: "camera",
    intentionalHold: false,
  });
  assert.equal(decision.acceptAsCharacterAnimation, false);
  assert.equal(decision.code, "CAMERA_NOT_CHARACTER");
});

test("a generated clip that never reaches the export is rejected", () => {
  const decision = reviewMotionDelivery({
    role: "motion",
    sourcePresent: true,
    decodable: true,
    durationSeconds: 8.04,
    exportIncludesSource: false,
    classification: "character",
    intentionalHold: false,
  });
  assert.equal(decision.code, "SOURCE_NOT_IN_EXPORT");
});

test("an intentional hold stays a hold and an unknown measurement asks for review", () => {
  assert.equal(reviewMotionDelivery({
    role: "hold",
    sourcePresent: true,
    decodable: true,
    durationSeconds: 0.8,
    exportIncludesSource: true,
    classification: "frozen",
    intentionalHold: true,
  }).code, "INTENTIONAL_HOLD");
  assert.equal(reviewMotionDelivery({
    role: "lipsync",
    sourcePresent: true,
    decodable: true,
    durationSeconds: 2,
    exportIncludesSource: true,
    classification: "unknown",
    intentionalHold: false,
  }).code, "REVIEW_REQUIRED");
});

test("a center zoom explains itself and a shifted block does not", () => {
  const width = 40;
  const height = 40;
  const before = new Uint8Array(width * height);
  for (let y = 8; y < 32; y += 1) {
    for (let x = 8; x < 32; x += 1) before[y * width + x] = 200;
  }
  const zoomed = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(width - 1, Math.floor(8 + (x / width) * 16));
      const sourceY = Math.min(height - 1, Math.floor(8 + (y / height) * 16));
      zoomed[y * width + x] = before[sourceY * width + sourceX] ?? 0;
    }
  }
  const shifted = new Uint8Array(width * height);
  for (let y = 8; y < 32; y += 1) {
    for (let x = 16; x < 40; x += 1) shifted[y * width + x] = 200;
  }
  const zoom = zoomResidual(before, zoomed, width, height);
  const move = zoomResidual(before, shifted, width, height);
  assert.equal(zoom.residual < 5, true);
  assert.equal(move.residual > 20, true);
});
