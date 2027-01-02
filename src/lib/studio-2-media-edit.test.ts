import assert from "node:assert/strict";
import test from "node:test";
import { overlayActiveAt } from "@/lib/photo-video/text-overlay";
import { customerTextLook, ffmpegTextPaint, fitDisplayedMedia, fontPixels, measureCustomerText } from "@/lib/studio-2-text-measure";
import {
  timedLayers, layerColor, closingArtwork,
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
  const promo = ffmpegTextPaint("cta", 30);
  assert.equal(promo.fontcolor, "0xffffff");
  assert.equal(promo.box, "");
  assert.match(promo.shadow, /shadowcolor/);
  assert.equal(customerTextLook("cta", 30).background, "transparent");
  assert.equal(customerTextLook("commercial", 30).background.includes("255,255,255"), true);
  assert.ok(fontPixels(4, 320, 180) < fontPixels(4, 1280, 720));
  const wrapped = measureCustomerText({ text: "Bekijk het aanbod op HomeCheff.eu", size: 4, frameW: 320, frameH: 180, maxWidth: 0.42 });
  assert.ok(wrapped.lines.length <= 2);
  assert.equal(wrapped.lines.some((line) => line.split(" ").length === 1), false);
  const block = drawtextChain({
    layers: [{ id: "cta", kind: "text", text: "Bekijk het aanbod op HomeCheff.eu", x: 0.3, y: 0.7, start: 0, end: 4, size: 4 }],
    trimStart: 0,
    trimEnd: 16,
    fontPath: "/tmp/a.ttf",
    clean: false,
    frameW: 320,
    frameH: 180,
    textStyle: "cta",
    backgroundLuma: 30,
  });
  assert.equal(block.split("drawtext=").length - 1, 1);
  const wide = fitDisplayedMedia({ sourceW: 320, sourceH: 180, containerW: 1064, maxH: 800 });
  assert.ok(Math.abs(wide.width - 1064) < 1);
  assert.ok(Math.abs(wide.width / wide.height - 16 / 9) < 0.01);
  const mid = fitDisplayedMedia({ sourceW: 320, sourceH: 180, containerW: 690, maxH: 800 });
  assert.ok(Math.abs(mid.width - 690) < 1);
  const square = fitDisplayedMedia({ sourceW: 192, sourceH: 192, containerW: 1064, maxH: 700 });
  assert.ok(Math.abs(square.width - 700) < 1);
  assert.ok(Math.abs(square.height - 700) < 1);
  const portrait = fitDisplayedMedia({ sourceW: 782, sourceH: 1174, containerW: 1064, maxH: 700 });
  assert.ok(portrait.width < 1064);
  assert.ok(Math.abs(portrait.width / portrait.height - 782 / 1174) < 0.01);
  assert.match(block, /shadowcolor/);
  const clean = drawtextChain({ layers: edit.layers, trimStart: 0, trimEnd: 16, fontPath: "/tmp/a.ttf", clean: true });
  assert.equal(clean.includes("drawtext"), false);
});

test("a private edit keeps its typography and appends two seconds after the trim", () => {
  const edit = parseMediaEdit({ trimStart: .4, trimEnd: 7.5, layers: [
    { id: "a", kind: "text", text: "First", start: .7, end: 2.4, align: "left", color: "#ff2222", size: 7, shadow: true },
    { id: "b", kind: "text", text: "Second", start: 3.1, end: 7, align: "right", color: "#22ffff", shadow: false },
    { id: "c", kind: "text", text: "Follow us", endCard: "studio", cardSeconds: 2, color: "red:box=1" },
  ] });
  const layers = timedLayers(edit.layers, .4, 7.5);
  assert.deepEqual(layers.map(l => [l.start, l.end]), [[.7, 2.4], [3.1, 7], [7.5, 9.5]]);
  assert.equal(layerColor(layers[2], "social"), "#ffffff");
  assert.equal(layers[0].align, "left");
  assert.equal(layers[1].shadow, false);
  const filters = drawtextChain({ layers, trimStart: .4, trimEnd: 7.5, fontPath: "/tmp/test.ttf", clean: false });
  assert.match(filters, /fontcolor=0xff2222/);
  assert.match(filters, /fontcolor=0x22ffff/);
  assert.match(closingArtwork(layers[2], 720, 1280), /Follow us/);
  assert.doesNotMatch(filters, /red:box/);
});

test("knieslide keeps the last frame and skips empty automatic blocks", async () => {
  const { applyOwnLines } = await import("@/lib/studio-2-direction");
  const edit = parseMediaEdit({ trimStart: .9, trimEnd: 8, layers: [
    { kind:"text", text:"Tekst", locked:true },
    { kind:"text", text:"Bekijk meer", endCard:"studio", cardSeconds:3 },
  ] });
  const result = applyOwnLines({ edit, duration:8, lines:["Tekst", "Vier je doelpunt", "", "Maak je eigen video"] });
  const placed = timedLayers(result.layers, .9, 8);
  assert.deepEqual(placed.map(l => l.text), ["Vier je doelpunt", "Maak je eigen video", "Bekijk meer"]);
  assert.ok(placed[0].start >= .9 && placed[1].end <= 8);
  assert.deepEqual([placed[2].start, placed[2].end], [8, 11]);
  assert.equal(timedLayers(edit.layers, .9, 8).length, 1);
});

test("knieslide instruction prepares only existing audio and keeps the CTA on the held picture", async () => {
  const { montageInstruction } = await import("@/lib/studio-2-direction");
  const prompt = "Kort mijn bestaande video in tot 7,1 seconden. Behoud het stadiongeluid. Toon Your photo. Your dream. en daarna Become the star. Laat het laatste juichende beeld vier seconden stilstaan. Voeg daarop een CTA toe met studio.homecheff.eu. Laat EVA aan het einde de boodschap uitspreken en laat beschikbare muziek doorlopen met een fade-out.";
  const base = parseMediaEdit({ musicAssetId:"music", voiceAssetId:"recording" });
  const plan = montageInstruction(base, prompt, 8, 3)!;
  assert.equal(plan.trimEnd, 7.1);
  assert.equal(plan.freezeSeconds, 4);
  assert.equal(plan.voiceStart, 7.1);
  assert.equal(plan.voiceAssetId,"recording");
  assert.ok(plan.loopMusic && plan.duckMusic && plan.fadeOut === 1);
  assert.deepEqual(timedLayers(plan.layers,0,11.1).map(l=>l.text),["Your photo. Your dream.","Become the star.","studio.homecheff.eu"]);
  assert.deepEqual(plan.layers.slice(-1).map(l=>[l.start,l.end]),[[7.1,11.1]]);
  assert.equal(montageInstruction(parseMediaEdit({}),prompt,8)?.voiceAssetId,null);
  assert.equal(montageInstruction(base,prompt,6),null);
  assert.equal(montageInstruction(base,prompt,8,5)?.freezeSeconds,5);
  assert.equal(parseMediaEdit({freezeSeconds:100}).freezeSeconds,30);
});
