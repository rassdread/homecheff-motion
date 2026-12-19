/**
 * One approved transparent plant layer.
 * A completed, running, or unclear record is never sent again.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readContinuityRequest } from "@/lib/studio-2-continuity";
import { geminiListPriceUsd } from "@/lib/studio-2-masked-edit";

const TRIAL_ID = "phase-51f24-plants";
const ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", TRIAL_ID);
const PLANT_SENTENCE = "Het moeten echt vijf grote wietplanten zijn, ongeveer tot zijn borst of schouders. Laat de rest hetzelfde.";

type TrialStatus = "RUNNING" | "COMPLETED" | "UNCLEAR" | "REJECTED_BEFORE_IMAGE" | "FAILED";

function walkImages(value: unknown, found: string[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walkImages(item, found);
    return;
  }
  const record = value as Record<string, unknown>;
  const data = record.data;
  const mime = String(record.mime_type ?? record.mimeType ?? "");
  if (typeof data === "string" && data.length > 1000 && mime.startsWith("image/")) found.push(data);
  for (const entry of Object.values(record)) {
    if (entry && typeof entry === "object") walkImages(entry, found);
  }
}

function numberAt(record: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number") return value;
  }
  return null;
}

function readUsage(body: Record<string, unknown>): Record<string, number | null> {
  const usage = (body.usage ?? body.usage_metadata ?? body.usageMetadata ?? {}) as Record<string, unknown>;
  return {
    inputTokens: numberAt(usage, ["input_tokens", "prompt_token_count", "promptTokenCount"]),
    outputTextTokens: numberAt(usage, ["output_text_tokens", "candidates_token_count"]),
    outputImageTokens: numberAt(usage, ["output_image_tokens", "image_token_count", "imageTokenCount"]),
    thinkingTokens: numberAt(usage, ["thinking_tokens", "thoughts_token_count", "thoughtsTokenCount"]),
    totalTokens: numberAt(usage, ["total_tokens", "total_token_count", "totalTokenCount"]),
  };
}

export function plantTrialDir(): string {
  return ROOT;
}

export async function runApprovedPlantLayer(input: { confirmed: boolean; projectId: string; message: string; ownerEmail: string }) {
  if (!input.confirmed || input.projectId !== "local-episode-onder-de-lampen") {
    return { status: 400, body: { ok: false, code: "NOT_CONFIRMED", sent: false, ordered: false } };
  }
  const reading = readContinuityRequest(input.message, [{ name: "Rasta", kind: "man" }, { name: "DESIGNER", kind: "woman" }, { name: "CHEFF", kind: "mascot" }]);
  if (!reading || !reading.add.includes("vijf planten") || reading.customerPays) {
    return { status: 400, body: { ok: false, code: "WRONG_REQUEST", sent: false, ordered: false } };
  }
  await mkdir(ROOT, { recursive: true });
  let existing: { status?: TrialStatus; providerRequests?: number } | null = null;
  try {
    existing = JSON.parse(await readFile(path.join(ROOT, "record.json"), "utf8")) as { status?: TrialStatus; providerRequests?: number };
  } catch {
    existing = null;
  }
  if (existing && existing.status !== "REJECTED_BEFORE_IMAGE") {
    return { status: 200, body: { ok: true, duplicate: true, sent: false, ordered: false, providerRequests: 0 } };
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false, ordered: false } };
  const record = {
    id: TRIAL_ID,
    status: "RUNNING" as TrialStatus,
    providerRequests: (existing?.providerRequests ?? 0) + 1,
    generations: 0,
    projectId: input.projectId,
    model: "gemini-nano-banana-3",
    apiVersion: "v1beta",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    requestKind: "separate-transparent-object-layer",
    inputImages: 0,
    thinkingLevel: "minimal",
    imageSize: "1K",
    background: "transparent",
    ownerEmail: input.ownerEmail,
    customerSentence: PLANT_SENTENCE,
    startedAt: new Date().toISOString(),
    invoicedUsd: null as null,
    calculatedUsd: null as number | null,
  };
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify(record, null, 2));
  const instruction = "Five separate photorealistic adult plants for a fictional garden comedy, each plant a distinct individual with its own stem and crown, similar height, daylight from the upper left, eye-level camera, natural soil at the base, soft contact shadows, realistic leaves. Isolated on a transparent background. No people, no watering can, no fence, no flowers, no pot, no text, no logo, and no extra plants.";
  const payload = {
    model: "gemini-nano-banana-3",
    input: [{ type: "text", text: instruction }],
    response_modalities: ["image"],
    response_format: { type: "image", background: "transparent", mime_type: "image/png", aspect_ratio: "4:3", image_size: "1K" },
    generation_config: { thinking_level: "minimal" },
  };
  const started = Date.now();
  let response: Response;
  try {
    response = await fetch(record.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(180000),
    });
  } catch (error) {
    record.status = "UNCLEAR";
    record.calculatedUsd = null;
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, finishedAt: new Date().toISOString(), processingMs: Date.now() - started, error: error instanceof Error ? error.name : "REQUEST_FAILED" }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, ordered: false, retry: false } };
  }
  const rawText = await response.text();
  const processingMs = Date.now() - started;
  if (!response.ok) {
    const status: TrialStatus = response.status >= 500 ? "UNCLEAR" : "REJECTED_BEFORE_IMAGE";
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status, finishedAt: new Date().toISOString(), processingMs, error: `HTTP_${response.status}` }, null, 2));
    await writeFile(path.join(ROOT, "error-status.txt"), `HTTP ${response.status}\n${rawText.slice(0, 400).replace(key, "[redacted]")}`);
    return { status: response.status, body: { ok: false, code: status, sent: true, ordered: false, retry: status === "REJECTED_BEFORE_IMAGE" } };
  }
  const body = JSON.parse(rawText) as Record<string, unknown>;
  const images: string[] = [];
  walkImages(body, images);
  const last = images.at(-1);
  const usage = readUsage(body);
  await writeFile(path.join(ROOT, "usage.json"), JSON.stringify(usage));
  if (!last) {
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", usage, finishedAt: new Date().toISOString(), processingMs, error: "NO_IMAGE" }, null, 2));
    return { status: 502, body: { ok: false, code: "NO_IMAGE", sent: true, ordered: false, retry: false } };
  }
  const png = Buffer.from(last, "base64");
  await writeFile(path.join(ROOT, "raw.png"), png);
  const decoded = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let transparent = 0;
  let opaque = 0;
  for (let index = 3; index < decoded.data.length; index += 4) {
    if (decoded.data[index] < 16) transparent += 1;
    else opaque += 1;
  }
  const priced = geminiListPriceUsd({
    inputTokens: usage.inputTokens ?? undefined,
    outputTextTokens: usage.outputTextTokens ?? undefined,
    outputImageTokens: usage.outputImageTokens ?? undefined,
    thinkingTokens: usage.thinkingTokens ?? undefined,
  });
  const saved = {
    ...record,
    status: "COMPLETED" as const,
    generations: 1,
    usage,
    calculatedUsd: priced.usd,
    outputWidth: decoded.info.width,
    outputHeight: decoded.info.height,
    bytes: png.length,
    transparentPixels: transparent,
    opaquePixels: opaque,
    nativeTransparency: transparent > 0,
    finishedAt: new Date().toISOString(),
    processingMs,
  };
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify(saved, null, 2));
  return { status: 200, body: { ok: true, sent: true, ordered: false, duplicate: false, processingMs, calculatedUsd: priced.usd, width: decoded.info.width, height: decoded.info.height, nativeTransparency: transparent > 0 } };
}
