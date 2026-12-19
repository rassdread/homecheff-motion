import assert from "node:assert/strict";
import test from "node:test";
import { collectProviderImages, developmentExceptionAllowed, DEVELOPMENT_ACCEPT_LABEL, layerDecompositionPayload, layerDecompositionQuote } from "./studio-2-layer-quote";
import { seriesStyleFor, styleFromSentence } from "./studio-2-series-style";
import { confirmDevelopmentLayerTrial, confirmLayerTrial, saveReturnedLayers } from "../server/studio/gemini-layer-decomposition";
import sharp from "sharp";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

test("the layer quote uses the measured input and the published 1K image ceiling", () => {
  const quote = layerDecompositionQuote();
  assert.equal(quote.inputTokens, 1373);
  assert.equal(quote.inputUsd, 0.0021);
  assert.equal(quote.outputUsdMax, 0.2016);
  assert.equal(quote.knownMaximumUsd, 0.2037);
  assert.equal(quote.thinkingUpperBoundUsd, null);
  assert.equal(quote.hardGuarantee, false);
  assert.equal(quote.sendAllowed, false);
  const payload = layerDecompositionPayload("test");
  assert.equal(payload.response_format.background, undefined);
  assert.equal(payload.response_format.mime_type, "image/png");
  assert.equal(payload.response_format.aspect_ratio, "9:16");
  assert.equal(payload.response_format.image_size, "1K");
  assert.equal(payload.generation_config.thinking_level, "minimal");
});

test("every returned layer is kept, not only the first", async () => {
  const images = collectProviderImages({
    steps: [
      { type: "model_output", content: [
        { type: "image", mime_type: "image/png", data: Buffer.from("laag-nul").toString("base64") },
        { type: "image", mime_type: "image/png", data: Buffer.from("laag-een").toString("base64") },
      ] },
    ],
  });
  assert.equal(images.length, 2);
  const dir = await mkdtemp(path.join(os.tmpdir(), "layers-"));
  try {
    const names = await saveReturnedLayers({ steps: [{ content: [
      { type: "image", mime_type: "image/png", data: Buffer.from("achtergrond-laag").toString("base64") },
      { type: "image", mime_type: "image/png", data: Buffer.from("rasta-met-gieter").toString("base64") },
    ] }] }, dir);
    assert.deepEqual(names, ["layer-0.png", "layer-1.png"]);
    assert.equal((await readFile(path.join(dir, "layer-1.png"))).toString(), "rasta-met-gieter");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("confirmation does not call the provider while thinking has no ceiling", async () => {
  let called = 0;
  const dir = await mkdtemp(path.join(os.tmpdir(), "trial-"));
  try {
    const first = await confirmLayerTrial({
      confirmedLabel: "Bevestig deze beeldproef — maximaal $0,75",
      projectId: "local-episode-onder-de-lampen",
      root: dir,
      fetchImpl: (async () => {
        called += 1;
        return new Response();
      }) as typeof fetch,
    });
    assert.equal(first.body.sent, false);
    assert.equal(first.body.code, "NO_RELIABLE_CEILING");
    assert.equal(called, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a recorded trial is not sent a second time", async () => {
  let called = 0;
  const dir = await mkdtemp(path.join(os.tmpdir(), "trial-send-"));
  const source = path.join(dir, "source.png");
  try {
    await (await import("node:fs/promises")).writeFile(source, "bron");
    const fetchImpl = (async () => {
      called += 1;
      return Response.json({ steps: [{ content: [
        { type: "image", mime_type: "image/png", data: Buffer.from("achtergrond-laag").toString("base64") },
        { type: "image", mime_type: "image/png", data: Buffer.from("rasta-met-gieter").toString("base64") },
      ] }] });
    }) as typeof fetch;
    const first = await confirmLayerTrial({
      confirmedLabel: "Bevestig deze beeldproef — maximaal $0,75",
      projectId: "local-episode-onder-de-lampen",
      root: dir,
      sourceFile: source,
      sendGate: true,
      fetchImpl,
    });
    assert.equal(first.body.savedLayers, 2);
    const second = await confirmLayerTrial({
      confirmedLabel: "Bevestig deze beeldproef — maximaal $0,75",
      projectId: "local-episode-onder-de-lampen",
      root: dir,
      sourceFile: source,
      sendGate: true,
      fetchImpl,
    });
    assert.equal(second.body.duplicate, true);
    assert.equal(called, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a thought image is not stored as a scene layer", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "layers-thought-"));
  try {
    const names = await saveReturnedLayers({ steps: [
      { type: "thought", content: [{ type: "image", mime_type: "image/png", data: Buffer.from("denkbeeld-extra").toString("base64") }] },
      { type: "model_output", content: [{ type: "image", mime_type: "image/png", data: Buffer.from("achtergrond-laag").toString("base64") }] },
    ] }, dir);
    assert.deepEqual(names, ["layer-0.png"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the local owner can accept one variable-cost trial and a second click does not send", async () => {
  let called = 0;
  const dir = await mkdtemp(path.join(os.tmpdir(), "dev-trial-"));
  const source = path.join(dir, "source.png");
  const png = await sharp({ create: { width: 4, height: 8, channels: 4, background: { r: 10, g: 80, b: 20, alpha: 1 } } }).png().toBuffer();
  const cutout = await sharp({ create: { width: 4, height: 8, channels: 4, background: { r: 200, g: 20, b: 20, alpha: 0 } } }).png().toBuffer();
  const layers = [png, cutout, cutout, cutout];
  try {
    await (await import("node:fs/promises")).writeFile(source, png);
    const fetchImpl = (async () => {
      called += 1;
      return Response.json({
        usage: { total_input_tokens: 1373, total_thought_tokens: 20, output_image_tokens: 1120 },
        steps: [{ type: "model_output", content: layers.map((item) => ({ type: "image", mime_type: "image/png", data: item.toString("base64") })) }],
      });
    }) as typeof fetch;
    const owner = {
      confirmedLabel: DEVELOPMENT_ACCEPT_LABEL,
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
    const refused = await confirmDevelopmentLayerTrial({ ...owner, ownerEmail: "klant@example.com" });
    assert.equal(refused.body.sent, false);
    assert.equal(developmentExceptionAllowed({ localFixture: false, localDatabase: true, localHost: true, ownerEmail: "steve@homecheff.eu", projectId: "local-episode-onder-de-lampen", label: DEVELOPMENT_ACCEPT_LABEL }), false);
    const first = await confirmDevelopmentLayerTrial(owner);
    const second = await confirmDevelopmentLayerTrial(owner);
    assert.equal(first.body.savedLayers, 4);
    assert.equal(first.body.review.withoutPlants, true);
    assert.equal(second.body.duplicate, true);
    assert.equal(called, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the series style stays with this production", () => {
  const own = seriesStyleFor("local-steve", "local-episode-onder-de-lampen");
  assert.equal(own?.environmentStyle, "photorealistic");
  assert.equal(own?.characterStyles.rasta, "stylized-3d");
  assert.equal(own?.characterStyles.sergio, "photorealistic");
  assert.equal(own?.stonePath, true);
  assert.equal(seriesStyleFor("klant-bakkerij", "taarten"), null);
  const other = styleFromSentence("klant-bakkerij", "Laat alles echt lijken, alleen mijn mascotte moet een tekenfilmfiguur blijven.");
  assert.equal(other.characterStyles.rasta, undefined);
  assert.equal(other.characterStyles.mascotte, "stylized-3d");
});
