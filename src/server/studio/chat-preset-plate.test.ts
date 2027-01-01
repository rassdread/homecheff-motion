import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { fitPlateToSourceRatio, plateEditSize } from "@/server/studio/chat-preset-plate";

test("preset plates are fitted to the source photo ratio before Vidu", async () => {
  assert.equal(plateEditSize(0.75), "1024x1536");
  assert.equal(plateEditSize(1.33), "1536x1024");
  const plate = await sharp({ create: { width: 1024, height: 1536, channels: 3, background: "green" } }).jpeg().toBuffer();
  const fitted = await fitPlateToSourceRatio(plate, 0.75);
  const meta = await sharp(fitted).metadata();
  assert.ok(meta.width && meta.height);
  assert.ok(Math.min(meta.width, meta.height) >= 1080);
  assert.ok(Math.abs(meta.width / meta.height / 0.75 - 1) < 0.02);
});
