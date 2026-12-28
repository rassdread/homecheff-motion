/** OpenAI /v1/images/generations + /v1/images/edits request helpers — model-aware parameter gating. */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { isBlobStorageUrl } from "@/lib/studio-media-classification";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";

const OPENAI_IMAGE_GENERATIONS_URL = "https://api.openai.com/v1/images/generations";
const OPENAI_IMAGE_EDITS_URL = "https://api.openai.com/v1/images/edits";

export function resolveOpenAiImageModel(): string {
  return (
    process.env.STUDIO_SCENE_IMAGE_MODEL?.trim() ||
    process.env.OPENAI_IMAGE_MODEL?.trim() ||
    "dall-e-3"
  );
}

/** Model used for source-image edit when the primary model is text-only (e.g. dall-e-3). */
export function resolveOpenAiImageEditModel(): string {
  const primary = resolveOpenAiImageModel();
  if (openAiImageModelSupportsEdit(primary)) {
    return primary;
  }
  return (
    process.env.STUDIO_SCENE_IMAGE_EDIT_MODEL?.trim() ||
    process.env.OPENAI_IMAGE_EDIT_MODEL?.trim() ||
    "gpt-image-1"
  );
}

/** Edit-precision model on the account and in the image guide fetched 2026-12-16. Not a price. */
export const LIVE_IMAGE_MODEL = "gpt-image-2.6-sunburst";

/** gpt-image-1 and DALL-E stopped before gpt-image-2. Stored job rows keep their original model string. */
export function imageModelIsRetired(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  return (
    normalized.startsWith("gpt-image-1") ||
    normalized.startsWith("dall-e-2") ||
    normalized.startsWith("dall-e-3")
  );
}

/** Model sent on a new request. A retired configured id is replaced. An explicit historical id passed into a form is not rewritten here. */
export function resolveLiveImageModel(configured = resolveOpenAiImageModel()): string {
  return imageModelIsRetired(configured) ? LIVE_IMAGE_MODEL : configured;
}

export function resolveLiveImageEditModel(): string {
  return resolveLiveImageModel(resolveOpenAiImageEditModel());
}

export function openAiImageModelSupportsEdit(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  return (
    normalized.startsWith("gpt-image") ||
    normalized.startsWith("chatgpt-image") ||
    normalized.startsWith("dall-e-2")
  );
}

export function openAiImageEditSupportsInputFidelity(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (normalized.startsWith("gpt-image-2")) {
    return false;
  }
  return normalized.startsWith("gpt-image-1") || normalized.startsWith("gpt-image-1.5");
}

/** gpt-image-1 family accepts multiple reference images in one edit request. */
export function openAiImageEditSupportsMultiReference(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (normalized.startsWith("dall-e-2")) {
    return false;
  }
  return (
    normalized.startsWith("gpt-image-1") ||
    normalized.startsWith("gpt-image-2") ||
    normalized.startsWith("chatgpt-image")
  );
}

/** DALL-E 2/3 accept response_format; gpt-image and unknown models must not send it. */
export function openAiImageGenerationSupportsResponseFormat(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (normalized.startsWith("gpt-image")) {
    return false;
  }
  return normalized.startsWith("dall-e-2") || normalized.startsWith("dall-e-3");
}

export function buildOpenAiImageGenerationsBody(params: {
  model: string;
  prompt: string;
  size: string;
  n?: number;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: params.model,
    prompt: params.prompt.slice(0, 4000),
    n: params.n ?? 1,
    size: params.size,
  };
  if (openAiImageGenerationSupportsResponseFormat(params.model)) {
    body.response_format = "url";
  }
  return body;
}

/** Last-line safety net before fetch — strips response_format for gpt-image even if a helper added it. */
export function stripUnsafeOpenAiImageGenerationParams(
  body: Record<string, unknown>
): Record<string, unknown> {
  const safe = { ...body };
  const model = String(safe.model ?? "").trim().toLowerCase();
  if (model.startsWith("gpt-image")) {
    delete safe.response_format;
  }
  if (!openAiImageGenerationSupportsResponseFormat(String(safe.model ?? ""))) {
    delete safe.response_format;
  }
  return safe;
}

export function prepareOpenAiImageGenerationsBody(params: {
  model: string;
  prompt: string;
  size: string;
  n?: number;
}): Record<string, unknown> {
  return stripUnsafeOpenAiImageGenerationParams(buildOpenAiImageGenerationsBody(params));
}

export type OpenAiImageGenerationLogContext = {
  helperPath: string;
  route?: string;
  model: string;
  body: Record<string, unknown>;
};

/** Temporary production diagnostics — logs model/body keys before OpenAI fetch. */
export function logOpenAiImageGenerationRequest(context: OpenAiImageGenerationLogContext): void {
  console.info(
    "[studio-openai-image-generations]",
    JSON.stringify({
      route: context.route ?? null,
      helperPath: context.helperPath,
      model: context.model,
      bodyModel: String(context.body.model ?? ""),
      envStudioSceneImageModel: process.env.STUDIO_SCENE_IMAGE_MODEL?.trim() ?? null,
      envOpenAiImageModel: process.env.OPENAI_IMAGE_MODEL?.trim() ?? null,
      bodyKeys: Object.keys(context.body),
      includesResponseFormat: Object.prototype.hasOwnProperty.call(context.body, "response_format"),
      timestamp: new Date().toISOString(),
    })
  );
}

export async function fetchOpenAiImageGenerations(params: {
  apiKey: string;
  body: Record<string, unknown>;
  logContext?: Omit<OpenAiImageGenerationLogContext, "body" | "model"> & {
    model?: string;
  };
}): Promise<Response> {
  const model = String(params.body.model ?? params.logContext?.model ?? resolveLiveImageModel());
  const body = stripUnsafeOpenAiImageGenerationParams({ ...params.body, model });

  logOpenAiImageGenerationRequest({
    helperPath: params.logContext?.helperPath ?? "fetchOpenAiImageGenerations",
    route: params.logContext?.route,
    model,
    body,
  });

  return fetch(OPENAI_IMAGE_GENERATIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

export type OpenAiImageEditReferenceImage = {
  buffer: Buffer;
  filename?: string;
  contentType?: string;
  role?: "reference" | "logo" | "product" | "background";
  referenceId?: string;
};

export type OpenAiImageEditParams = {
  model: string;
  prompt: string;
  size: string;
  imageBuffer: Buffer;
  imageFilename?: string;
  imageContentType?: string;
  /** Additional reference images (gpt-image-1 family only). Logos should be marked role=logo. */
  additionalImages?: OpenAiImageEditReferenceImage[];
  maskBuffer?: Buffer;
  maskFilename?: string;
  inputFidelity?: "high" | "low";
  n?: number;
  quality?: string;
  outputFormat?: "png" | "jpeg" | "webp";
};

export function buildOpenAiImageEditFormData(params: OpenAiImageEditParams): FormData {
  const bytes = new Uint8Array(params.imageBuffer);
  const blob = new Blob([bytes], {
    type: params.imageContentType ?? "image/png",
  });
  const form = new FormData();
  form.append("model", params.model);
  form.append("prompt", params.prompt.slice(0, 32000));
  form.append("size", params.size);
  form.append("n", String(params.n ?? 1));
  if (params.quality) form.append("quality", params.quality);
  if (params.outputFormat) form.append("output_format", params.outputFormat);

  const supportsMulti = openAiImageEditSupportsMultiReference(params.model);
  const hasAdditional = supportsMulti && Boolean(params.additionalImages?.length);
  // OpenAI rejects repeated `image` parts ("Duplicate parameter"); multi-image
  // edits require array syntax `image[]` for every file including BASE.
  const imageField = hasAdditional ? "image[]" : "image";
  form.append(imageField, blob, params.imageFilename ?? "source.png");

  if (hasAdditional && params.additionalImages?.length) {
    for (const [index, ref] of params.additionalImages.entries()) {
      const refBytes = new Uint8Array(ref.buffer);
      const refBlob = new Blob([refBytes], { type: ref.contentType ?? "image/png" });
      const suffix = ref.role === "logo" ? "logo" : ref.role ?? "ref";
      form.append(imageField, refBlob, ref.filename ?? `${suffix}_${index + 1}.png`);
    }
  }

  if (params.maskBuffer) {
    const maskBytes = new Uint8Array(params.maskBuffer);
    const maskBlob = new Blob([maskBytes], { type: "image/png" });
    form.append("mask", maskBlob, params.maskFilename ?? "mask.png");
  }
  if (
    params.inputFidelity &&
    openAiImageEditSupportsInputFidelity(params.model)
  ) {
    form.append("input_fidelity", params.inputFidelity);
  }
  return form;
}

export type OpenAiImageEditLogContext = {
  helperPath: string;
  route?: string;
  model: string;
  hasSourceImage: boolean;
  hasMask?: boolean;
  inputFidelity?: "high" | "low" | null;
  referenceImageCount?: number;
  providerSupportsMultiReference?: boolean;
};

export function logOpenAiImageEditRequest(context: OpenAiImageEditLogContext): void {
  console.info(
    "[studio-openai-image-edits]",
    JSON.stringify({
      route: context.route ?? null,
      helperPath: context.helperPath,
      model: context.model,
      hasSourceImage: context.hasSourceImage,
      hasMask: context.hasMask ?? false,
      inputFidelity: context.inputFidelity ?? null,
      referenceImageCount: context.referenceImageCount ?? 1,
      providerSupportsMultiReference: context.providerSupportsMultiReference ?? false,
      timestamp: new Date().toISOString(),
    })
  );

  if (
    typeof process !== "undefined" &&
    process.env.NODE_ENV !== "production" &&
    context.referenceImageCount &&
    context.referenceImageCount > 1 &&
    context.providerSupportsMultiReference === false
  ) {
    // eslint-disable-next-line no-console
    console.warn(
      "[studio-openai-image-edits] providerSupportsMultiReference=false — extra references omitted from provider payload"
    );
  }
}

function sourceImageFile(contentType: string, buffer: Buffer): {
  buffer: Buffer;
  contentType: string;
  filename: string;
} {
  const ext =
    contentType.includes("jpeg") || contentType.includes("jpg") ? "jpg"
    : contentType.includes("webp") ? "webp"
    : "png";
  return { buffer, contentType, filename: `source.${ext}` };
}

function decodeDataImageUrl(imageUrl: string): { buffer: Buffer; contentType: string } | null {
  const match = imageUrl.match(/^data:([^;,]+)?((?:;[^;,=]+=[^;,]+)*)(;base64)?,([\s\S]*)$/);
  if (!match) return null;
  const contentType = match[1]?.trim() || "image/png";
  const payload = match[4] ?? "";
  const buffer = match[3] ? Buffer.from(payload, "base64") : Buffer.from(decodeURIComponent(payload));
  return { buffer, contentType };
}

export async function fetchSourceImageBuffer(imageUrl: string): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
}> {
  const value = imageUrl.trim();
  if (value.startsWith("data:")) {
    const decoded = decodeDataImageUrl(value);
    if (!decoded?.buffer.length) {
      throw new Error("Failed to fetch source image (400).");
    }
    return sourceImageFile(decoded.contentType, decoded.buffer);
  }
  const res = isBlobStorageUrl(value) ? await fetchStudioBlob(value) : await fetch(value);
  if (!res.ok) {
    throw new Error(`Failed to fetch source image (${res.status}).`);
  }
  const contentType = res.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
  const arrayBuffer = await res.arrayBuffer();
  return sourceImageFile(contentType, Buffer.from(arrayBuffer));
}

export async function fetchOpenAiImageEdits(params: {
  apiKey: string;
  edit: OpenAiImageEditParams;
  /** Local fixture mode returns a stand-in image. A live internal edit sets this so the same edit call reaches the provider. */
  forceLiveProvider?: boolean;
  logContext?: Omit<OpenAiImageEditLogContext, "model" | "hasSourceImage" | "inputFidelity"> & {
    model?: string;
  };
}): Promise<Response> {
  const model = params.edit.model || params.logContext?.model || resolveLiveImageEditModel();
  const editParams: OpenAiImageEditParams = { ...params.edit, model };

  logOpenAiImageEditRequest({
    helperPath: params.logContext?.helperPath ?? "fetchOpenAiImageEdits",
    route: params.logContext?.route,
    model,
    hasSourceImage: true,
    hasMask: Boolean(editParams.maskBuffer),
    inputFidelity: editParams.inputFidelity ?? null,
    referenceImageCount: 1 + (editParams.additionalImages?.length ?? 0),
    providerSupportsMultiReference: openAiImageEditSupportsMultiReference(model),
  });

  const form = buildOpenAiImageEditFormData(editParams);
  if (localCreativeFixtureEnabled() && !params.forceLiveProvider) {
    const sceneFile = join(process.cwd(), "public/fixtures/phase4f2b4-scene.png");
    const png = existsSync(sceneFile)
      ? readFileSync(sceneFile).toString("base64")
      : "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    return new Response(JSON.stringify({ data: [{ b64_json: png }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  return fetch(OPENAI_IMAGE_EDITS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: form,
  });
}
