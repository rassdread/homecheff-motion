import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { TERRACE_ACCEPT_LABEL } from "./studio-2-layer-quote";
import { buildTerraceMask, confirmTerraceEdit } from "../server/studio/opening-paving";

test("the terrace mask is the bottom-right grass and stays off the pot and shoes", async () => {
  const decoded = await sharp(".local-media/orders/approved-opening/protected.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = buildTerraceMask(decoded.info.width, decoded.info.height);
  let count = 0;
  for (let index = 0; index < decoded.info.width * decoded.info.height; index += 1) {
    if (mask[index * 4] > 127) count += 1;
  }
  const at = (x: number, y: number) => mask[(y * decoded.info.width + x) * 4] ?? 0;
  assert.equal(decoded.info.width, 1530);
  assert.equal(decoded.info.height, 2720);
  assert.ok(count / (decoded.info.width * decoded.info.height) > 0.05);
  assert.ok(count / (decoded.info.width * decoded.info.height) < 0.10);
  assert.equal(at(1400, 2600), 255);
  assert.equal(at(1130, 2000), 0);
  assert.equal(at(810, 2070), 0);
  assert.equal(at(200, 2550), 0);
  assert.equal(at(950, 2360), 0);
  assert.equal(at(950, 2320), 0);
});

test("the terrace edit sends once and does not replace the approved opening", async () => {
  let called = 0;
  const dir = await mkdtemp(path.join(os.tmpdir(), "terrace-"));
  const source = path.join(dir, "source.png");
  const png = await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 20, g: 90, b: 30, alpha: 1 } } }).png().toBuffer();
  await writeFile(source, png);
  const fetchImpl = (async () => {
    called += 1;
    return Response.json({ steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: png.toString("base64") }] }] });
  }) as typeof fetch;
  const owner = {
    confirmedLabel: TERRACE_ACCEPT_LABEL,
    projectId: "local-episode-onder-de-lampen",
    ownerEmail: "steve@homecheff.eu",
    ownerId: "local-owner",
    localFixture: true,
    localDatabase: true,
    localHost: true,
    root: dir,
    sourceFile: source,
    fetchImpl,
  };
  try {
    const held = await confirmTerraceEdit({ ...owner, selectionApproved: false });
    assert.equal(held.body.sent, false);
    assert.equal(called, 0);
    const first = await confirmTerraceEdit({ ...owner, selectionApproved: true });
    const second = await confirmTerraceEdit({ ...owner, selectionApproved: true });
    assert.equal(first.body.protectedFile, true);
    assert.equal(first.body.outsideChanged, 0);
    assert.equal(second.body.duplicate, true);
    assert.equal(called, 1);
    const approved = await readFile(".local-media/orders/approved-opening/protected.png");
    assert.ok(approved.byteLength > 1000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
