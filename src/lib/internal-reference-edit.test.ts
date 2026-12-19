import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { buildOpenAiImageEditFormData } from "./openai-image-generation";
import { executeInternalReferenceEdit, priceImageEditUsage, secondReferenceEditAllowed } from "./internal-reference-edit";

test("image edit cost uses the published token rates and needs every usage part", () => {
  const cost = priceImageEditUsage({
    output_tokens: 8508,
    input_tokens_details: { text_tokens: 200, image_tokens: 1000 },
  });
  assert.ok(cost);
  assert.equal(cost.usd, 200 * 5 / 1_000_000 + 1000 * 8 / 1_000_000 + 8508 * 30 / 1_000_000);
  assert.equal(priceImageEditUsage({ output_tokens: 8508 }), null);
  assert.equal(priceImageEditUsage({ input_tokens_details: { text_tokens: 1 } }), null);
});

test("the second edit waits for a cheap, complete, successful first edit", () => {
  assert.equal(secondReferenceEditAllowed({ costUsd: 0.74, usageComplete: true, technicalOk: true }), true);
  assert.equal(secondReferenceEditAllowed({ costUsd: 0.75, usageComplete: true, technicalOk: true }), false);
  assert.equal(secondReferenceEditAllowed({ costUsd: 0.2, usageComplete: false, technicalOk: true }), false);
  assert.equal(secondReferenceEditAllowed({ costUsd: 0.2, usageComplete: true, technicalOk: false }), false);
});

test("the shared edit form keeps quality on the existing edit call", () => {
  const form = buildOpenAiImageEditFormData({
    model: "gpt-image-2.6-sunburst",
    prompt: "portrait",
    size: "1536x2304",
    quality: "max",
    outputFormat: "png",
    imageBuffer: Buffer.from("base"),
  });
  assert.equal(form.get("quality"), "max");
  assert.equal(form.get("output_format"), "png");
  assert.equal(form.get("input_fidelity"), null);
  assert.equal(form.getAll("image").length, 1);
});

test("a finished ledger is not sent to the provider again", async () => {
  process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
  delete process.env.VERCEL;
  delete process.env.RENDER;
  let calls = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({
      data: [{ b64_json: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" }],
      usage: { output_tokens: 10, input_tokens_details: { text_tokens: 4, image_tokens: 6 } },
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const dir = mkdtempSync(path.join(tmpdir(), "internal-edit-"));
  const input = {
    apiKey: "test-key",
    model: "gpt-image-2.6-sunburst",
    prompt: "portrait",
    size: "1536x2304",
    quality: "max",
    sourceFile: "source.png",
    sourceBytes: Buffer.from("source"),
    outputPng: path.join(dir, "out.png"),
    ledgerFile: path.join(dir, "out.json"),
    provenance: "test",
  };
  const previousFixture = process.env.HC_LOCAL_CREATIVE_FIXTURE;
  const previousVercel = process.env.VERCEL;
  const previousRender = process.env.RENDER;
  try {
    const first = await executeInternalReferenceEdit(input);
    const second = await executeInternalReferenceEdit(input);
    assert.equal(calls, 1);
    assert.equal(first.calledProvider, true);
    assert.equal(first.technicalOk, false);
    assert.equal(second.calledProvider, false);
  } finally {
    globalThis.fetch = original;
    if (previousFixture === undefined) delete process.env.HC_LOCAL_CREATIVE_FIXTURE;
    else process.env.HC_LOCAL_CREATIVE_FIXTURE = previousFixture;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousRender === undefined) delete process.env.RENDER;
    else process.env.RENDER = previousRender;
  }
});
