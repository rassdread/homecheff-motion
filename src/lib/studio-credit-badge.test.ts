import assert from "node:assert/strict";
import test from "node:test";
import { STUDIO_CREDIT_TEXT, planStudioCredit, studioCreditRatio } from "@/lib/studio-credit-badge";

const frames: Array<[number, number, "9:16" | "2:3" | "1:1" | "4:5" | "16:9"]> = [
  [1080, 1920, "9:16"],
  [1080, 1620, "2:3"],
  [1080, 1080, "1:1"],
  [1080, 1350, "4:5"],
  [1920, 1080, "16:9"],
];

test("the studio credit starts at the top left on every delivery frame", () => {
  for (const [width, height, ratio] of frames) {
    assert.equal(studioCreditRatio(width, height), ratio);
    const plan = planStudioCredit({ frameWidth: width, frameHeight: height, logoAppearsAt: 29.125 });
    assert.equal(plan.text, STUDIO_CREDIT_TEXT);
    assert.equal(plan.anchor, "top-left");
    assert.equal(plan.fullWidthBar, false);
    assert.equal(plan.fadeOutEnd, 29.125);
    const held = planStudioCredit({ frameWidth: width, frameHeight: height, logoAppearsAt: 29.125, duration: 35.733 });
    assert.equal(held.fadeOutEnd, 35.733);
    assert.ok(Math.abs(plan.box.x - width * 0.05) <= 1);
    assert.ok(Math.abs(plan.box.y - height * 0.05) <= 1);
    assert.ok(plan.box.width <= width * 0.42 + 1);
    assert.ok(plan.box.y + plan.box.height < height * 0.2);
  }
});

test("a blocked top-left corner moves the credit to the top right", () => {
  const plan = planStudioCredit({
    frameWidth: 1080,
    frameHeight: 1620,
    logoAppearsAt: 29.125,
    protected: [{ x: 0, y: 0, width: 400, height: 220 }],
  });
  assert.equal(plan.anchor, "top-right");
  assert.ok(plan.box.x > 1080 / 2);
  assert.ok(plan.box.y < 1620 * 0.12);
  assert.equal(plan.clearsProtected, true);
});
