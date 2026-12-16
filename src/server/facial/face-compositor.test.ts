import assert from "node:assert/strict";
import test from "node:test";
import { closeRestingMouth, closeTrackedMouth, measureDarkMouth, mouthBoxFromAnchors } from "@/server/facial/face-compositor";
import { cheffIsolateRig } from "@/server/facial/cheff-punchline";
import { mouthCoverIsPublishable, CHEFF_NEUTRAL_MOUTH_PROBE } from "@/server/facial/cheff-punchline";

test("closing the mouth moves the chin and leaves the eyes untouched", () => {
  const width = 80;
  const height = 80;
  const frame = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < frame.length; i += 4) {
    frame[i] = 180;
    frame[i + 1] = 140;
    frame[i + 2] = 110;
    frame[i + 3] = 255;
  }
  for (let y = 30; y < 48; y += 1) {
    for (let x = 28; x < 52; x += 1) {
      const index = (y * width + x) * 4;
      frame[index] = 20;
      frame[index + 1] = 10;
      frame[index + 2] = 10;
    }
  }
  const anchors = {
    upperLip: { x: 40, y: 30 },
    lowerLip: { x: 40, y: 48 },
    mouthLeft: { x: 28, y: 40 },
    mouthRight: { x: 52, y: 40 },
    chin: { x: 40, y: 62 },
    cheekLeft: { x: 18, y: 42 },
    cheekRight: { x: 62, y: 42 },
    eyeLeft: { x: 30, y: 16 },
    eyeRight: { x: 50, y: 16 },
  };
  const eye = (16 * width + 30) * 4;
  const closed = closeRestingMouth({ frame, width, height, anchors });
  assert.equal(closed.chinShiftPx > 0, true);
  assert.equal(closed.frame[eye], frame[eye]);
  const mouth = (36 * width + 40) * 4;
  assert.equal(closed.frame[mouth] > 40, true);
  const shirt = (70 * width + 40) * 4;
  assert.equal(closed.frame[shirt], frame[shirt]);
  assert.equal(closed.preservedPixels > 0, true);
  const belowChin = (70 * width + 40) * 4;
  frame[belowChin] = 255;
  const again = closeRestingMouth({ frame, width, height, anchors });
  assert.equal(again.frame[belowChin], 255);
});

test("a scaled dark mouth measures a larger width", () => {
  function paint(scale: number) {
    const width = 80;
    const height = 40;
    const frame = new Uint8ClampedArray(width * height * 4);
    frame.fill(220);
    const w = Math.round(16 * scale);
    for (let y = 10; y < 22; y += 1) {
      for (let x = 32 - w / 2; x < 32 + w / 2; x += 1) {
        const index = (y * width + Math.round(x)) * 4;
        frame[index] = 10;
        frame[index + 1] = 10;
        frame[index + 2] = 10;
      }
    }
    return measureDarkMouth({ frame, width, height, search: [0, 0, width, height] });
  }
  const base = paint(1);
  const bigger = paint(1.5);
  assert.ok(base && bigger);
  assert.equal(bigger.width > base.width, true);
});

test("tracking reports scale and the rejected ellipse probe stays unpublished", () => {
  const rig = cheffIsolateRig();
  const box = mouthBoxFromAnchors(rig.anchors);
  assert.ok(box);
  const frame = new Uint8ClampedArray(rig.frameWidth * rig.frameHeight * 4);
  frame.fill(200);
  const moved = closeTrackedMouth({
    frame,
    width: rig.frameWidth,
    height: rig.frameHeight,
    rig,
    fromBox: box,
    toBox: [box[0] + 4, box[1] + 2, box[2], box[3]],
    amount: 0,
  });
  assert.equal(moved.scale > 0, true);
  assert.equal(moved.chinShiftPx, 0);
  assert.equal(mouthCoverIsPublishable(CHEFF_NEUTRAL_MOUTH_PROBE), false);
});
