import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { restorePixelsOutsideSelection, selectionToOpenAiMask } from "./editor-mask-lock";

test("the edit mask is transparent on the selection and the other pixels stay the source", async () => {
  const width = 4;
  const height = 2;
  const source = await sharp(Buffer.from([
    10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120,
    1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13,
  ]), { raw: { width, height, channels: 3 } }).png().toBuffer();
  const edited = await sharp(Buffer.alloc(width * height * 3, 255), { raw: { width, height, channels: 3 } }).png().toBuffer();
  const selection = await sharp(Buffer.from([
    255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]), { raw: { width, height, channels: 4 } }).png().toBuffer();
  const locked = await restorePixelsOutsideSelection(source, edited, selection);
  const pixels = await sharp(locked).removeAlpha().raw().toBuffer();
  assert.deepEqual([...pixels.subarray(0, 3)], [255, 255, 255]);
  assert.deepEqual([...pixels.subarray(3, 6)], [40, 50, 60]);

  const openAi = await selectionToOpenAiMask(selection);
  const alpha = await sharp(openAi).ensureAlpha().raw().toBuffer();
  assert.equal(alpha[3], 0);
  assert.equal(alpha[7], 255);
});
