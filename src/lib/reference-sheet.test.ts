import assert from "node:assert/strict";
import test from "node:test";
import { extractSheetCells } from "@/lib/reference-sheet";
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
