import assert from "node:assert/strict";
import test from "node:test";
import { buildOpenAiImageEditFormData } from "@/lib/openai-image-generation";
import { imageEditInputTokens, sergioFaceReferenceRequest } from "@/lib/sergio-face-reference";

test("sergio face request stays one unexecuted edit on the existing route", () => {
  const request = sergioFaceReferenceRequest();
  assert.equal(request.executable, false);
  assert.equal(request.customerHc, null);
  assert.equal(request.endpoint, "POST /v1/images/edits");
  assert.equal(request.model, "gpt-image-2.6-sunburst");
  assert.equal(request.size, "1536x2304");
  assert.equal(request.quality, "max");
  assert.equal(request.journeyAttached, false);
  assert.equal(request.inputFidelity, null);
  assert.equal(request.multiReference, true);
  assert.equal(request.sources.filter((source) => source.role === "primary").length, 1);
  assert.equal(request.sentFiles[0], "sergio-face-close.jpg");
  assert.equal(request.sentFiles[1], "sergio-wall-full.jpg");
  assert.equal(request.sentFiles.includes("sergio-indoor-close.jpg"), false);
  assert.equal(request.sources.length, 9);
  assert.equal(imageEditInputTokens(1024, 1024), 1024);
  assert.equal(request.outputTokens, 8508);
  assert.ok(request.estimatedUsd > 0.25 && request.estimatedUsd < 0.35);
  assert.match(request.prompt, /Do not beautify/);
  assert.match(request.prompt, /closed mouth/);
  assert.match(request.prompt, /hoodie/);

  const [primary, ...rest] = request.sentFiles;
  const form = buildOpenAiImageEditFormData({
    model: request.model,
    prompt: request.prompt,
    size: request.size,
    quality: request.quality,
    imageBuffer: Buffer.from("a"),
    imageFilename: primary,
    imageContentType: "image/jpeg",
    additionalImages: rest.map((file) => ({
      buffer: Buffer.from("b"),
      filename: file,
      contentType: "image/jpeg",
    })),
  });
  const files = form.getAll("image[]").map((part) => (part instanceof File ? part.name : ""));
  assert.deepEqual(files, request.sentFiles);
  assert.equal(form.get("input_fidelity"), null);
});
