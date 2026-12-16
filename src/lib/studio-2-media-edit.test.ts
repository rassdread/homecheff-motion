import assert from "node:assert/strict";
import test from "node:test";
import { overlayActiveAt } from "@/lib/photo-video/text-overlay";
import { customerTextLook, ffmpegTextPaint } from "@/lib/studio-2-text-measure";
import {
  cropRectFrom,
  drawtextChain,
  editIntentFromPrompt,
  findExportByKey,
  layerOnOutput,
  layerVisibleAt,
  outputWindow,
  parseMediaEdit,
} from "@/lib/studio-2-media-edit";

test("timed text is hidden outside its window and untimed text stays", () => {
  assert.equal(layerVisibleAt({ start: 0, end: 3 }, 2.9), true);
  assert.equal(layerVisibleAt({ start: 5, end: 9 }, 4.9), false);
  assert.equal(layerVisibleAt({ start: 5, end: 9 }, 5), true);
  assert.equal(overlayActiveAt({ startSeconds: 12, endSeconds: 15 }, 15), false);
  assert.equal(overlayActiveAt({}, 8), true);
});

test("a chosen interval keeps the source bounds", () => {
  const window = outputWindow({ trimStart: 4.2, trimEnd: 24.7, duration: 30 });
  assert.equal(window.start, 4.2);
  assert.equal(window.end, 24.7);
  assert.ok(Math.abs(window.seconds - 20.5) < 0.001);
  const layer = layerOnOutput({ start: 5, end: 9 }, 4.2, 24.7);
  assert.ok(layer);
  assert.ok(Math.abs(layer.start - 0.8) < 0.001);
  assert.ok(Math.abs(layer.end - 4.8) < 0.001);
});

test("the same export key is found and a prompt opens the editor", () => {
  assert.equal(findExportByKey([{ id: "a", key: "same", clean: false, title: "V2" }], "same")?.id, "a");
  assert.equal(findExportByKey([], "same"), null);
  assert.equal(editIntentFromPrompt("Zet hier tekst in beeld."), "text");
  assert.equal(editIntentFromPrompt("Voeg ondertiteling toe."), "subtitle");
  assert.equal(editIntentFromPrompt("Maak deze video korter."), "trim");
  assert.equal(editIntentFromPrompt("rode loper"), null);
});

test("a customer crop is not forced to a center square", () => {
  const rect = cropRectFrom({ left: 40, top: 10, width: 200, height: 120, imageWidth: 320, imageHeight: 180 });
  assert.deepEqual(rect, { left: 40, top: 10, width: 200, height: 120 });
  assert.equal(cropRectFrom({ left: 300, top: 0, width: 40, height: 40, imageWidth: 320, imageHeight: 180 }), null);
  const edit = parseMediaEdit({
    trimStart: 1,
    layers: [
      { id: "a", kind: "text", text: "Ontdek HomeCheff", x: 0.5, y: 0.2, start: 0, end: 3, size: 4 },
      { id: "b", kind: "subtitle", text: "Alles uit jouw buurt", x: 0.5, y: 0.8, start: 5, end: 9, size: 3 },
    ],
  });
  assert.equal(edit.layers.length, 2);
  assert.equal(edit.layers[1]?.kind, "subtitle");
  const chain = drawtextChain({
    layers: edit.layers,
    trimStart: 0,
    trimEnd: 16,
    fontPath: "/Library/Fonts/Arial.ttf",
    clean: false,
  });
  assert.match(chain, /Ontdek HomeCheff/);
  assert.match(chain, /between/);
  assert.match(chain, /alpha=/);
  const promo = ffmpegTextPaint("cta");
  assert.equal(promo.fontcolor, "0xffffff");
  assert.match(promo.box, /box=1/);
  assert.equal(customerTextLook("cta").color, "#ffffff");
  assert.equal(customerTextLook("cta").background.includes("0, 109, 82"), false);
  const clean = drawtextChain({ layers: edit.layers, trimStart: 0, trimEnd: 16, fontPath: "/tmp/a.ttf", clean: true });
  assert.equal(clean.includes("drawtext"), false);
});
