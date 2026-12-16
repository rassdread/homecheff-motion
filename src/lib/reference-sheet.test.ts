import assert from "node:assert/strict";
import test from "node:test";
import { extractRegions, extractSheetCells, sheetCellBounds } from "@/lib/reference-sheet";
import { measureDarkMouth } from "@/server/facial/face-compositor";

test("a fixed grid keeps painted cells and marks an empty cell", () => {
  const width = 40;
  const height = 20;
  const frame = new Uint8ClampedArray(width * height * 4);
  frame.fill(255);
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 20; x += 1) {
      const index = (y * width + x) * 4;
      frame[index] = 10;
      frame[index + 3] = 255;
    }
  }
  const cells = extractSheetCells({ frame, width, height, cols: 2, rows: 1, margin: 0 });
  assert.equal(cells.length, 2);
  assert.equal(cells[0].empty, false);
  assert.equal(cells[1].empty, true);
  assert.equal(cells[0].width, 20);
});

test("a 3 by 3 grid and a 5 by 9 grid keep their cell counts", () => {
  assert.equal(sheetCellBounds({ width: 90, height: 90, cols: 3, rows: 3 }).length, 9);
  assert.equal(sheetCellBounds({ width: 50, height: 90, cols: 5, rows: 9 }).length, 45);
});

test("mixed regions keep their role and mark an empty or duplicate cell", () => {
  const width = 30;
  const height = 20;
  const frame = new Uint8ClampedArray(width * height * 4);
  frame.fill(255);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const index = (y * width + x) * 4;
      frame[index] = 20;
    }
  }
  for (let y = 0; y < 8; y += 1) {
    for (let x = 10; x < 18; x += 1) {
      const index = (y * width + x) * 4;
      frame[index] = 20;
    }
  }
  const regions = extractRegions({
    frame,
    width,
    height,
    regions: [
      { id: "face", role: "identity", x: 0, y: 0, width: 8, height: 8 },
      { id: "copy", role: "identity", x: 10, y: 0, width: 8, height: 8 },
      { id: "strip", role: "speech", x: 0, y: 12, width: 20, height: 6 },
    ],
  });
  assert.equal(regions[0].role, "identity");
  assert.equal(regions[0].empty, false);
  assert.equal(regions[1].duplicateOf, "face");
  assert.equal(regions[2].empty, true);
  assert.equal(regions[2].role, "speech");
});

test("a wider dark mouth measures a larger width on a controlled frame", () => {
  function paint(width: number) {
    const frame = new Uint8ClampedArray(80 * 40 * 4);
    frame.fill(220);
    for (let y = 16; y < 24; y += 1) {
      for (let x = 10; x < 10 + width; x += 1) {
        const index = (y * 80 + x) * 4;
        frame[index] = 0;
        frame[index + 1] = 0;
        frame[index + 2] = 0;
      }
    }
    return frame;
  }
  const narrow = measureDarkMouth({ frame: paint(12), width: 80, height: 40, search: [0, 0, 80, 40] });
  const wide = measureDarkMouth({ frame: paint(28), width: 80, height: 40, search: [0, 0, 80, 40] });
  assert.ok(narrow && wide);
  assert.equal(wide.width > narrow.width, true);
});
