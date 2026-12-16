import assert from "node:assert/strict";
import test from "node:test";
import { CHEFF_FACE_CALIBRATION, RASTA_FACE_CALIBRATION, missingApprovedShapes, safeToMirrorCharacter, selectSpeechAsset } from "@/lib/facial-viewpoint-preparation";
import { measureDarkMouth } from "@/server/facial/face-compositor";

test("CHEFF and Rasta do not share jaw settings, and a missing shape stays missing", () => {
  assert.notEqual(CHEFF_FACE_CALIBRATION.maxJawDropPx, RASTA_FACE_CALIBRATION.maxJawDropPx);
  assert.equal(safeToMirrorCharacter("cheff"), false);
  const assets = [{
    viewpoint: "threeQuarterLeft" as const,
    shape: "X" as const,
    status: "local_candidate" as const,
    ownerId: "owner-a",
  }];
  assert.equal(selectSpeechAsset({ assets, viewpoint: "threeQuarterLeft", shape: "X", ownerId: "owner-a" }), null);
  assert.equal(missingApprovedShapes({ assets, viewpoint: "threeQuarterLeft", ownerId: "owner-a" }).includes("X"), true);
  assert.equal(selectSpeechAsset({
    assets: [{ ...assets[0], status: "approved" }],
    viewpoint: "front",
    shape: "X",
    ownerId: "owner-a",
  }), null);
});

test("a wider dark mouth measures a larger width", () => {
  function blob(width: number) {
    const frame = new Uint8ClampedArray(80 * 40 * 4);
    frame.fill(220);
    for (let y = 10; y < 30; y += 1) {
      for (let x = 10; x < 10 + width; x += 1) {
        const index = (y * 80 + x) * 4;
        frame[index] = 10;
        frame[index + 1] = 10;
        frame[index + 2] = 10;
      }
    }
    return measureDarkMouth({ frame, width: 80, height: 40, search: [0, 0, 80, 40] });
  }
  const narrow = blob(12);
  const wide = blob(28);
  assert.ok(narrow && wide);
  assert.equal(wide.width > narrow.width * 1.5, true);
});
