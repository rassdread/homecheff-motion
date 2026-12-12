import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { comedyUnpaidFailureShouldClear } from "@/lib/studio-comedy-step-guard";
import { cropTalkingHeadStill, talkingHeadCropRect } from "@/server/lipsync/providers/replicate-sonic";

test("an unpaid lipsync failure without a provider job can be sent again", () => {
  assert.equal(
    comedyUnpaidFailureShouldClear({ status: "failed", hc: 0 }),
    true
  );
  assert.equal(
    comedyUnpaidFailureShouldClear({ status: "failed", hc: 0, videoUrl: "" }),
    true
  );
  assert.equal(
    comedyUnpaidFailureShouldClear({
      status: "failed",
      hc: 0,
      videoUrl: "https://example.test/lipsync.mp4",
    }),
    false
  );
  assert.equal(comedyUnpaidFailureShouldClear({ status: "failed", hc: 100 }), false);
  assert.equal(comedyUnpaidFailureShouldClear({ status: "done", hc: 0 }), false);
});

test("the talking-head crop keeps the upper face square", async () => {
  const rect = talkingHeadCropRect(1024, 1536);
  assert.deepEqual(rect, { left: 192, top: 20, size: 640 });
  assert.deepEqual(talkingHeadCropRect(1024, 1536, "face"), { left: 328, top: 184, size: 369 });
  const source = await sharp({
    create: { width: 1024, height: 1536, channels: 3, background: { r: 20, g: 120, b: 40 } },
  })
    .png()
    .toBuffer();
  const previous = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(source, { status: 200, headers: { "content-type": "image/png" } })) as typeof fetch;
  try {
    const cropped = await cropTalkingHeadStill("https://example.test/plate.png");
    const meta = await sharp(cropped).metadata();
    assert.equal(meta.width, 640);
    assert.equal(meta.height, 640);
  } finally {
    globalThis.fetch = previous;
  }
});
