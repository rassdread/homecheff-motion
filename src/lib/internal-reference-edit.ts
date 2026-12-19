/**
 * One local image edit through the existing edits call.
 * No customer HC, no public route, and no second attempt after a started call.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { fetchOpenAiImageEdits } from "@/lib/openai-image-generation";

/** Official gpt-image-2.6 rates per token. Cached rates do not apply to /v1/images/edits. */
export const IMAGE_EDIT_USD_PER_TOKEN = {
  textInput: 5 / 1_000_000,
  imageInput: 8 / 1_000_000,
  imageOutput: 30 / 1_000_000,
} as const;

export type ImageEditCost = {
  textTokens: number;
  imageInputTokens: number;
  imageOutputTokens: number;
  usd: number;
};

export function priceImageEditUsage(usage: unknown): ImageEditCost | null {
  if (!usage || typeof usage !== "object") return null;
  const record = usage as {
    output_tokens?: unknown;
    input_tokens_details?: { text_tokens?: unknown; image_tokens?: unknown };
    output_tokens_details?: { image_tokens?: unknown };
  };
  const textTokens = record.input_tokens_details?.text_tokens;
  const imageInputTokens = record.input_tokens_details?.image_tokens;
  const detailedOutput = record.output_tokens_details?.image_tokens;
  const imageOutputTokens = typeof detailedOutput === "number" ? detailedOutput : record.output_tokens;
  if (typeof textTokens !== "number" || typeof imageInputTokens !== "number" || typeof imageOutputTokens !== "number") {
    return null;
  }
  if (textTokens < 0 || imageInputTokens < 0 || imageOutputTokens < 0) return null;
  const usd =
    textTokens * IMAGE_EDIT_USD_PER_TOKEN.textInput +
    imageInputTokens * IMAGE_EDIT_USD_PER_TOKEN.imageInput +
    imageOutputTokens * IMAGE_EDIT_USD_PER_TOKEN.imageOutput;
  return { textTokens, imageInputTokens, imageOutputTokens, usd };
}

export function secondReferenceEditAllowed(input: {
  costUsd: number | null;
  usageComplete: boolean;
  technicalOk: boolean;
}): boolean {
  return input.technicalOk && input.usageComplete && input.costUsd !== null && input.costUsd < 0.75;
}

export function pngDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24 || buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

export type InternalEditRecord = {
  requestId: string;
  status: "started" | "completed" | "failed";
  model: string;
  endpoint: "POST /v1/images/edits";
  size: string;
  quality: string;
  sourceFile: string;
  attachedFiles?: string[];
  outputFile: string;
  prompt: string;
  referenceUse: "neutral_face";
  approvalStatus: "PENDING_OWNER_VISUAL_APPROVAL";
  customerHc: null;
  provenance: string;
  startedAt: string;
  completedAt?: string;
  httpStatus?: number;
  width?: number;
  height?: number;
  usage?: unknown;
  cost?: ImageEditCost;
  error?: string;
};

export type InternalEditResult = {
  calledProvider: boolean;
  technicalOk: boolean;
  usageComplete: boolean;
  costUsd: number | null;
  record: InternalEditRecord;
};

function requestIdFor(input: { model: string; size: string; quality: string; prompt: string; sourceFile: string }): string {
  return createHash("sha256")
    .update([input.model, input.size, input.quality, input.prompt, input.sourceFile].join("\n"))
    .digest("hex")
    .slice(0, 16);
}

function readRecord(file: string): InternalEditRecord | null {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as InternalEditRecord;
}

export async function executeInternalReferenceEdit(input: {
  apiKey: string;
  model: string;
  prompt: string;
  size: string;
  quality: string;
  sourceFile: string;
  sourceBytes: Buffer;
  sourceContentType?: string;
  additionalImages?: Array<{ filename: string; bytes: Buffer; contentType: string }>;
  outputPng: string;
  ledgerFile: string;
  provenance: string;
}): Promise<InternalEditResult> {
  const requestId = requestIdFor(input);
  const existing = readRecord(input.ledgerFile);
  if (existing) {
    return {
      calledProvider: false,
      technicalOk: existing.status === "completed" && existing.width !== undefined,
      usageComplete: existing.cost !== undefined,
      costUsd: existing.cost?.usd ?? null,
      record: existing,
    };
  }
  if (!localCreativeFixtureEnabled()) {
    throw new Error("Internal reference edit is only available in the local fixture.");
  }
  mkdirSync(path.dirname(input.ledgerFile), { recursive: true });
  const [widthText, heightText] = input.size.split("x");
  const started: InternalEditRecord = {
    requestId,
    status: "started",
    model: input.model,
    endpoint: "POST /v1/images/edits",
    size: input.size,
    quality: input.quality,
    sourceFile: input.sourceFile,
    attachedFiles: [path.basename(input.sourceFile), ...(input.additionalImages ?? []).map((image) => image.filename)],
    outputFile: input.outputPng,
    prompt: input.prompt,
    referenceUse: "neutral_face",
    approvalStatus: "PENDING_OWNER_VISUAL_APPROVAL",
    customerHc: null,
    provenance: input.provenance,
    startedAt: new Date().toISOString(),
  };
  writeFileSync(input.ledgerFile, JSON.stringify(started, null, 2));
  try {
    const response = await fetchOpenAiImageEdits({
      apiKey: input.apiKey,
      forceLiveProvider: true,
      edit: {
        model: input.model,
        prompt: input.prompt,
        size: input.size,
        quality: input.quality,
        outputFormat: "png",
        n: 1,
        imageBuffer: input.sourceBytes,
        imageFilename: path.basename(input.sourceFile),
        imageContentType: input.sourceContentType ?? "image/png",
        additionalImages: input.additionalImages?.map((image) => ({
          buffer: image.bytes,
          filename: image.filename,
          contentType: image.contentType,
        })),
      },
      logContext: { helperPath: "executeInternalReferenceEdit", route: "internal-reference-edit" },
    });
    const payload = (await response.json()) as {
      data?: Array<{ b64_json?: string }>;
      usage?: unknown;
      error?: { message?: string };
    };
    if (!response.ok || !payload.data?.[0]?.b64_json) {
      const failed: InternalEditRecord = {
        ...started,
        status: "failed",
        httpStatus: response.status,
        completedAt: new Date().toISOString(),
        usage: payload.usage,
        error: payload.error?.message ?? "The edit returned no image.",
      };
      writeFileSync(input.ledgerFile, JSON.stringify(failed, null, 2));
      return { calledProvider: true, technicalOk: false, usageComplete: false, costUsd: null, record: failed };
    }
    const image = Buffer.from(payload.data[0].b64_json, "base64");
    const dimensions = pngDimensions(image);
    const cost = priceImageEditUsage(payload.usage);
    const technicalOk = dimensions?.width === Number(widthText) && dimensions?.height === Number(heightText);
    mkdirSync(path.dirname(input.outputPng), { recursive: true });
    writeFileSync(input.outputPng, image);
    const completed: InternalEditRecord = {
      ...started,
      status: technicalOk ? "completed" : "failed",
      httpStatus: response.status,
      completedAt: new Date().toISOString(),
      width: dimensions?.width,
      height: dimensions?.height,
      usage: payload.usage,
      cost: cost ?? undefined,
      error: technicalOk ? undefined : "The image size does not match the request.",
    };
    writeFileSync(input.ledgerFile, JSON.stringify(completed, null, 2));
    return {
      calledProvider: true,
      technicalOk,
      usageComplete: cost !== null,
      costUsd: cost?.usd ?? null,
      record: completed,
    };
  } catch (error) {
    const failed: InternalEditRecord = {
      ...started,
      status: "failed",
      completedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "The edit request failed.",
    };
    writeFileSync(input.ledgerFile, JSON.stringify(failed, null, 2));
    return { calledProvider: true, technicalOk: false, usageComplete: false, costUsd: null, record: failed };
  }
}
