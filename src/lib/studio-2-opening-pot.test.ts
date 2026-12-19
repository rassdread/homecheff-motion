import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { POT_ACCEPT_LABEL } from "./studio-2-layer-quote";
import { visibleBetween, dominantColumn } from "./studio-2-spatial";
import { buildPotMask, confirmPotEdit, potEditAllowed } from "../server/studio/opening-pot-edit";

test("between both sides rejects an object beside the body", () => {
  const width = 12;
  const height = 1;
  const left = new Uint8Array(width);
  const right = new Uint8Array(width);
  const subject = new Uint8Array(width);
  left[2] = 1;
  right[6] = 1;
  subject[4] = 1;
  subject[9] = 1;
  const between = visibleBetween({ subject, left, right, width, height, maxGap: 4 });
  assert.equal(between.accepted[4], 1);
  assert.equal(between.accepted[9], 0);
  between.accepted[9] = 1;
  const column = dominantColumn(between.accepted, width, height);
  assert.equal(column[4], 1);
  assert.equal(column[9], 0);
});

test("the opening mask is the gap between the trouser legs", async () => {
  const decoded = await sharp(".local-media/orders/gemini-trials/phase-51f26-garden/scene.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = buildPotMask(new Uint8Array(decoded.data), decoded.info.width, decoded.info.height);
  let count = 0;
  let minX = decoded.info.width;
  let maxX = 0;
  for (let index = 0; index < decoded.info.width * decoded.info.height; index += 1) {
    if (mask[index * 4] <= 127) continue;
    count += 1;
    const x = index % decoded.info.width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  const handPot = (1760 * decoded.info.width + 760) * 4;
  const lawn = (1910 * decoded.info.width + 554) * 4;
  assert.equal(mask[handPot], 0);
  assert.equal(mask[lawn], 0);
  assert.equal(decoded.info.width, 1530);
  assert.equal(decoded.info.height, 2720);
  assert.ok(count > 2500 && count < 4500);
  assert.ok(minX > 500 && maxX < 600);
});

test("a customer cannot start the pot correction", () => {
  assert.equal(potEditAllowed({
    localFixture: false,
    localDatabase: true,
    localHost: true,
    ownerEmail: "steve@homecheff.eu",
    projectId: "local-episode-onder-de-lampen",
    label: POT_ACCEPT_LABEL,
  }), false);
});

test("the pot correction sends once and keeps a second click from sending", async () => {
  let called = 0;
  const dir = await mkdtemp(path.join(os.tmpdir(), "pot-"));
  const source = path.join(dir, "source.png");
  const png = await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 20, g: 90, b: 30, alpha: 1 } } }).png().toBuffer();
  await writeFile(source, png);
  const fetchImpl = (async () => {
    called += 1;
    return Response.json({ steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: png.toString("base64") }] }] });
  }) as typeof fetch;
  const owner = {
    confirmedLabel: POT_ACCEPT_LABEL,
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
    const held = await confirmPotEdit(owner);
    assert.equal(held.body.sent, false);
    assert.equal(held.body.code, "SELECTION_AWAITING_REVIEW");
    assert.equal(called, 0);
    const first = await confirmPotEdit({ ...owner, selectionApproved: true });
    const second = await confirmPotEdit({ ...owner, selectionApproved: true });
    assert.equal(first.body.sent, true);
    assert.equal(first.body.protectedFile, true);
    assert.equal(first.body.outsideChanged, 0);
    assert.equal(second.body.duplicate, true);
    assert.equal(called, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
