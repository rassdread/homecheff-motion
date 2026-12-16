import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fitDisplayedMedia } from "@/lib/studio-2-text-measure";

test("a small source scales to the available frame and keeps its ratio", () => {
  const wide = fitDisplayedMedia({ sourceW: 320, sourceH: 180, containerW: 1064, maxH: 800 });
  assert.ok(Math.abs(wide.width - 1064) < 1);
  assert.ok(Math.abs(wide.height - 598.5) < 1);
  const mid = fitDisplayedMedia({ sourceW: 320, sourceH: 180, containerW: 690, maxH: 800 });
  assert.ok(Math.abs(mid.width - 690) < 1);
  assert.ok(Math.abs(mid.height - 388.125) < 1);
  const phone = fitDisplayedMedia({ sourceW: 320, sourceH: 180, containerW: 358, maxH: 700 });
  assert.ok(Math.abs(phone.width - 358) < 1);
  assert.ok(Math.abs(phone.height - 201.375) < 1);
  const garden = fitDisplayedMedia({ sourceW: 782, sourceH: 1174, containerW: 1064, maxH: 630 });
  assert.ok(garden.width < 1064);
  assert.ok(Math.abs(garden.width / garden.height - 782 / 1174) < 0.01);
  assert.ok(Math.abs(garden.height - 630) < 1);
  const square = fitDisplayedMedia({ sourceW: 192, sourceH: 192, containerW: 1064, maxH: 630 });
  assert.ok(Math.abs(square.width - 630) < 1);
  assert.ok(Math.abs(square.height - 630) < 1);
});

test("the player frame is not sized by the video intrinsic width", () => {
  const css = readFileSync(new URL("../components/studio-2/studio-2.css", import.meta.url), "utf8");
  assert.match(css, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.s2-player > video/);
  assert.match(css, /position:\s*absolute/);
  assert.match(css, /object-fit:\s*contain/);
  assert.equal(css.includes("width: auto"), false);
  assert.equal(css.includes(".s2-play {"), false);
});
