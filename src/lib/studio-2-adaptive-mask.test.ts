import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expandConnectedObject, judgeLocalRepair } from "./studio-2-adaptive-mask";
import { readContinuityRequest } from "./studio-2-continuity";
import { estimateUndividedGeminiTotal } from "./studio-2-masked-edit";
import { chooseExistingResult, readResultVersion, redoResultChoice, undoResultChoice } from "./studio-2-result-choice";

function paint(width: number, height: number, pixels: Array<[number, number, number, number, number]>): Uint8Array {
  const image = new Uint8Array(width * height * 4);
  for (let index = 0; index < image.length; index += 4) image[index + 3] = 255;
  for (const [x, y, r, g, b] of pixels) {
    const offset = (y * width + x) * 4;
    image[offset] = r;
    image[offset + 1] = g;
    image[offset + 2] = b;
  }
  return image;
}

function seedAt(width: number, height: number, points: Array<[number, number]>): Uint8Array {
  const mask = new Uint8Array(width * height * 4);
  for (const [x, y] of points) {
    const offset = (y * width + x) * 4;
    mask[offset] = 255;
    mask[offset + 3] = 255;
  }
  return mask;
}

function covered(mask: Uint8Array, width: number, points: Array<[number, number]>): boolean {
  return points.every(([x, y]) => mask[(y * width + x) * 4] > 127);
}

test("grows every color of a connected object and stops at skin", () => {
  const width = 40;
  const height = 30;
  const cases: Array<{ name: string; object: Array<[number, number]>; skin: Array<[number, number]>; seed: Array<[number, number]> }> = [
    { name: "earring", object: [[8, 8], [9, 8], [10, 8], [10, 9]], skin: [[12, 8]], seed: [[8, 8]] },
    { name: "hair-accessory", object: [[10, 12], [10, 11], [10, 10], [11, 12], [9, 13]], skin: [[16, 12]], seed: [[10, 12]] },
    { name: "shirt-logo", object: [[20, 18], [21, 18], [22, 18], [21, 19]], skin: [], seed: [[20, 18]] },
    { name: "shoe", object: [[5, 24], [6, 24], [7, 24], [7, 25]], skin: [[7, 22]], seed: [[5, 24]] },
    { name: "table-object", object: [[15, 6], [16, 6], [17, 6], [16, 7]], skin: [], seed: [[15, 6]] },
    { name: "sticker", object: [[28, 4], [29, 4], [30, 4], [29, 5]], skin: [], seed: [[28, 4]] },
    { name: "decoration", object: [[4, 16], [5, 16], [6, 16], [5, 17]], skin: [], seed: [[4, 16]] },
    { name: "beside-face", object: [[12, 20], [13, 20], [14, 20]], skin: [[16, 20]], seed: [[12, 20]] },
    { name: "multicolor", object: [[18, 10], [19, 10], [20, 10], [20, 9], [18, 11]], skin: [], seed: [[19, 10]] },
    { name: "thin-spike", object: [[22, 14], [22, 13], [22, 12], [22, 11], [23, 14]], skin: [[25, 12]], seed: [[23, 14]] },
  ];
  let passed = 0;
  for (const item of cases) {
    const palette: Array<[number, number, number]> = [[20, 160, 50], [220, 190, 40], [200, 40, 40]];
    const colors = item.object.map(([x, y], index) => [x, y, ...palette[index % 3]] as [number, number, number, number, number]);
    const skinPixels = [...item.skin, [39, 29] as [number, number]].map(([x, y]) => [x, y, 210, 150, 110] as [number, number, number, number, number]);
    const image = paint(width, height, [...colors, ...skinPixels]);
    const expanded = expandConnectedObject(image, seedAt(width, height, item.seed), width, height);
    assert.ok(expanded, item.name);
    assert.equal(covered(expanded.object, width, item.object), true, item.name);
    assert.equal(covered(expanded.allowed, width, [...item.skin, [39, 29]]), false, item.name);
    passed += 1;
  }
  assert.equal(passed, 10);
  assert.equal(judgeLocalRepair({ outsideChanged: 0, residuePixels: 0, faceMaxDelta: 2 }), "PASS");
  assert.equal(judgeLocalRepair({ outsideChanged: 1, residuePixels: 0, faceMaxDelta: 0 }), "FAIL");
  assert.equal(judgeLocalRepair({ outsideChanged: 0, residuePixels: 8, faceMaxDelta: 0 }), "UNCERTAIN");
});

test("reads the follow-up sentences without ordering", () => {
  const cast = [{ name: "Rasta", kind: "man" as const }, { name: "DESIGNER", kind: "woman" as const }];
  const lines = [
    "Er zit nog een groen stukje in zijn haar.",
    "Nu is het goed.",
    "Gebruik deze.",
    "Laat de andere afbeelding ook zo.",
    "Nee, alleen bij deze scène.",
    "Gebruik dit kapsel voortaan.",
    "Laat de rest zoals het was.",
    "Maak mijn laatste wijziging ongedaan.",
  ];
  for (const line of lines) {
    const reading = readContinuityRequest(line, cast, []);
    assert.ok(reading, line);
    assert.equal(reading.sent, false);
    assert.equal(reading.customerPays, false);
  }
  assert.match(readContinuityRequest("Er zit nog een groen stukje in zijn haar.", cast, [])?.summary ?? "", /Rasta/);
  assert.equal(readContinuityRequest("Gebruik dit kapsel voortaan.", cast, [])?.question, "Zal ik dit voortaan bewaren?");
  const estimate = estimateUndividedGeminiTotal(4414);
  assert.equal(estimate.invoiceUsd, null);
  assert.ok(estimate.lowUsd < estimate.highUsd);
  assert.ok(estimate.highUsd < 0.1);
});

test("chooses an existing result without ordering", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "hc-choice-"));
  try {
    const chosen = await chooseExistingResult(root, "test-kapsel", "verbeterd");
    assert.equal(chosen.ordered, false);
    assert.equal(chosen.current, "verbeterd");
    const again = await chooseExistingResult(root, "test-kapsel", "eerste");
    assert.equal(again.previous, "verbeterd");
    assert.equal(again.ordered, false);
    const undone = await undoResultChoice(root, "test-kapsel");
    assert.equal(undone?.current, "verbeterd");
    const redone = await redoResultChoice(root, "test-kapsel");
    assert.equal(redone?.current, "eerste");
    const reloaded = await readResultVersion(root, "test-kapsel");
    assert.equal(reloaded?.current, "eerste");
    assert.equal(reloaded?.ordered, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
