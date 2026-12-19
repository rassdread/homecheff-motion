/**
 * One approved Gemini hard-mask edit.
 * A completed, running, or unclear record is never sent again.
 */

import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { selectTricolorAccessoryMask } from "@/lib/studio-2-mask-select";
import { LAMP_MASKED_EDIT_CONTEXT, geminiListPriceUsd, planMaskedCustomerEdit } from "@/lib/studio-2-masked-edit";
import { compareRgba, compositeRgba } from "@/lib/studio-2-pixel-protect";

const TRIAL_ID = "phase-51f22-hair";
const ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", TRIAL_ID);

type TrialStatus = "RUNNING" | "COMPLETED" | "UNCLEAR" | "REJECTED_BEFORE_IMAGE" | "FAILED";

type TrialRecord = {
  id: string;
  status: TrialStatus;
  providerRequests: number;
  generations: number;
  projectId: string;
  versionId: string;
  ownerEmail: string;
  sourceSha256: string;
  thinkingLevel: "minimal";
  endpoint: string;
  model: string;
  startedAt?: string;
  finishedAt?: string;
  processingMs?: number;
  instruction?: string;
  usage?: Record<string, number | null>;
  calculatedUsd?: number | null;
  invoicedUsd?: null;
  outputWidth?: number;
  outputHeight?: number;
  error?: string;
};

async function readRecord(): Promise<TrialRecord | null> {
  try {
    return JSON.parse(await readFile(path.join(ROOT, "record.json"), "utf8")) as TrialRecord;
  } catch {
    return null;
  }
}

async function writeRecord(record: TrialRecord): Promise<void> {
  await mkdir(ROOT, { recursive: true });
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify(record, null, 2));
}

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

function colorsInMask(rgba: Uint8Array, mask: Uint8Array): string[] {
  let green = 0;
  let yellow = 0;
  let red = 0;
  for (let index = 0; index < mask.length; index += 4) {
    if (mask[index] <= 127) continue;
    const r = rgba[index];
    const g = rgba[index + 1];
    const b = rgba[index + 2];
    if (g > 90 && g > r + 15 && g > b + 15) green += 1;
    if (r > 170 && g > 140 && b < 100) yellow += 1;
    if (r > 150 && r > g + 40 && r > b + 30) red += 1;
  }
  return [green > 20 ? "green" : "", yellow > 20 ? "yellow" : "", red > 20 ? "red" : ""].filter(Boolean);
}

export async function runApprovedHairEdit(input: {
  confirmed: boolean;
  projectId: string;
  message: string;
  ownerEmail: string;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!input.confirmed || input.projectId !== LAMP_MASKED_EDIT_CONTEXT.projectId) {
    return { status: 400, body: { ok: false, code: "NOT_APPROVED", sent: false } };
  }
  const existing = await readRecord();
  if (existing && existing.status !== "REJECTED_BEFORE_IMAGE") {
    return {
      status: 200,
      body: {
        ok: existing.status === "COMPLETED",
        duplicate: true,
        status: existing.status,
        sent: false,
        providerRequests: 0,
        calculatedUsd: existing.calculatedUsd ?? null,
      },
    };
  }
  const plan = planMaskedCustomerEdit({
    message: input.message,
    projectId: input.projectId,
    cast: LAMP_MASKED_EDIT_CONTEXT.cast.map((member) => ({ name: member.name, kind: member.kind })),
    characters: {
      Rasta: { hair: LAMP_MASKED_EDIT_CONTEXT.characters.Rasta.hair, preserve: [...LAMP_MASKED_EDIT_CONTEXT.characters.Rasta.preserve] },
      CHEFF: { preserve: [...LAMP_MASKED_EDIT_CONTEXT.characters.CHEFF.preserve] },
    },
    scenePreserve: [...LAMP_MASKED_EDIT_CONTEXT.scenePreserve],
    objectDescription: "the colored chef-hat-shaped hair accessory",
  });
  if (!plan || !plan.withinTrialCeiling) {
    return { status: 400, body: { ok: false, code: "PLAN_REFUSED", sent: false } };
  }
  const sourcePath = path.join(process.cwd(), ".local-media", "orders", "scene-plates", LAMP_MASKED_EDIT_CONTEXT.sourceSceneId, "plate.png");
  const sourceBytes = await readFile(sourcePath);
  const sourceSha = createHash("sha256").update(sourceBytes).digest("hex");
  const decoded = await sharp(sourceBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = new Uint8Array(decoded.data);
  const selected = selectTricolorAccessoryMask(rgba, decoded.info.width, decoded.info.height);
  if (!selected) return { status: 409, body: { ok: false, code: "MASK_NOT_FOUND", sent: false } };
  const colors = colorsInMask(rgba, selected.mask);
  const planned = planMaskedCustomerEdit({
    message: input.message,
    projectId: input.projectId,
    cast: LAMP_MASKED_EDIT_CONTEXT.cast.map((member) => ({ name: member.name, kind: member.kind })),
    characters: {
      Rasta: { hair: LAMP_MASKED_EDIT_CONTEXT.characters.Rasta.hair, preserve: [...LAMP_MASKED_EDIT_CONTEXT.characters.Rasta.preserve] },
      CHEFF: { preserve: [...LAMP_MASKED_EDIT_CONTEXT.characters.CHEFF.preserve] },
    },
    scenePreserve: [...LAMP_MASKED_EDIT_CONTEXT.scenePreserve],
    objectDescription: colors.length > 0
      ? `the small ${colors.join(", ")} chef-hat-shaped hair accessory`
      : "the colored chef-hat-shaped hair accessory",
  });
  if (!planned) return { status: 400, body: { ok: false, code: "PLAN_REFUSED", sent: false } };
  await mkdir(ROOT, { recursive: true });
  await copyFile(sourcePath, path.join(ROOT, "original.png"));
  await sharp(Buffer.from(selected.mask), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(ROOT, "mask.png"));
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false } };
  const record: TrialRecord = {
    id: TRIAL_ID,
    status: "RUNNING",
    providerRequests: (existing?.providerRequests ?? 0) + 1,
    generations: 0,
    projectId: input.projectId,
    versionId: TRIAL_ID,
    ownerEmail: input.ownerEmail,
    sourceSha256: sourceSha,
    thinkingLevel: "minimal",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    model: "gemini-nano-banana-3",
    startedAt: new Date().toISOString(),
    instruction: planned.instruction,
    invoicedUsd: null,
  };
  await writeRecord(record);
  const payload = {
    model: "gemini-nano-banana-3",
    input: [
      {
        type: "image",
        mime_type: "image/png",
        data: sourceBytes.toString("base64"),
        annotations: [{ type: "image_metadata", reference_type: "base_image" }],
      },
      {
        type: "image",
        mime_type: "image/png",
        data: (await readFile(path.join(ROOT, "mask.png"))).toString("base64"),
        annotations: [{ type: "image_metadata", reference_type: "mask" }],
      },
      { type: "text", text: planned.instruction },
    ],
    response_modalities: ["text", "image"],
    response_format: { type: "image", mime_type: "image/png" },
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
    record.finishedAt = new Date().toISOString();
    record.processingMs = Date.now() - started;
    record.error = error instanceof Error ? error.name : "REQUEST_FAILED";
    await writeRecord(record);
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, retry: false } };
  }
  const rawText = await response.text();
  record.processingMs = Date.now() - started;
  record.finishedAt = new Date().toISOString();
  if (!response.ok) {
    record.status = response.status >= 500 ? "UNCLEAR" : "REJECTED_BEFORE_IMAGE";
    record.error = `HTTP_${response.status}`;
    await writeRecord(record);
    await writeFile(path.join(ROOT, "error-status.txt"), `HTTP ${response.status}\n${rawText.slice(0, 500).replace(key, "[redacted]")}`);
    return { status: response.status, body: { ok: false, code: record.status, sent: true, retry: record.status === "REJECTED_BEFORE_IMAGE" } };
  }
  const body = JSON.parse(rawText) as Record<string, unknown>;
  const images: string[] = [];
  walkImages(body, images);
  const last = images.at(-1);
  if (!last) {
    record.status = "UNCLEAR";
    record.error = "NO_IMAGE";
    await writeRecord(record);
    return { status: 502, body: { ok: false, code: "NO_IMAGE", sent: true, retry: false } };
  }
  const rawPng = Buffer.from(last, "base64");
  await writeFile(path.join(ROOT, "raw.png"), rawPng);
  const usage = readUsage(body);
  await writeFile(path.join(ROOT, "usage.json"), JSON.stringify(usage));
  const priced = geminiListPriceUsd({
    inputTokens: usage.inputTokens ?? undefined,
    outputTextTokens: usage.outputTextTokens ?? undefined,
    outputImageTokens: usage.outputImageTokens ?? undefined,
    thinkingTokens: usage.thinkingTokens ?? undefined,
  });
  record.usage = usage;
  record.calculatedUsd = priced.usd;
  record.generations = 1;
  record.status = "COMPLETED";
  const rawDecoded = await sharp(rawPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  record.outputWidth = rawDecoded.info.width;
  record.outputHeight = rawDecoded.info.height;
  if (rawDecoded.info.width === decoded.info.width && rawDecoded.info.height === decoded.info.height) {
    const difference = compareRgba(rgba, new Uint8Array(rawDecoded.data), selected.mask, decoded.info.width, decoded.info.height);
    const protectedImage = compositeRgba(rgba, new Uint8Array(rawDecoded.data), selected.mask, decoded.info.width, decoded.info.height);
    await sharp(Buffer.from(protectedImage.image), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(ROOT, "protected.png"));
    const diff = Buffer.alloc(decoded.info.width * decoded.info.height * 3);
    for (let index = 0; index < decoded.info.width * decoded.info.height; index += 1) {
      const changed = rawDecoded.data[index * 4] !== rgba[index * 4]
        || rawDecoded.data[index * 4 + 1] !== rgba[index * 4 + 1]
        || rawDecoded.data[index * 4 + 2] !== rgba[index * 4 + 2];
      const editable = selected.mask[index * 4] > 127;
      diff[index * 3] = changed && !editable ? 255 : 0;
      diff[index * 3 + 1] = changed && editable ? 255 : 0;
      diff[index * 3 + 2] = 0;
    }
    await sharp(diff, { raw: { width: decoded.info.width, height: decoded.info.height, channels: 3 } }).png().toFile(path.join(ROOT, "difference.png"));
    const box = selected.box;
    const crop = { left: box.left, top: box.top, width: box.right - box.left + 1, height: box.bottom - box.top + 1 };
    await sharp(sourceBytes).extract(crop).resize({ width: 480, kernel: "nearest" }).png().toFile(path.join(ROOT, "crop-original.png"));
    await sharp(rawPng).extract(crop).resize({ width: 480, kernel: "nearest" }).png().toFile(path.join(ROOT, "crop-raw.png"));
    await sharp(path.join(ROOT, "protected.png")).extract(crop).resize({ width: 480, kernel: "nearest" }).png().toFile(path.join(ROOT, "crop-protected.png"));
    await writeFile(path.join(ROOT, "difference-report.json"), JSON.stringify(difference, null, 2));
  }
  await writeRecord(record);
  const sourceAfter = createHash("sha256").update(await readFile(sourcePath)).digest("hex");
  return {
    status: 200,
    body: {
      ok: true,
      sent: true,
      duplicate: false,
      providerRequests: 1,
      generations: 1,
      calculatedUsd: record.calculatedUsd,
      invoicedUsd: null,
      processingMs: record.processingMs,
      outputWidth: record.outputWidth,
      outputHeight: record.outputHeight,
      sourceUnchanged: sourceAfter === sourceSha,
      thinkingLevel: "minimal",
    },
  };
}

export async function prepareHairMaskPreview(): Promise<{ ok: boolean; box?: TrialRecord extends never ? never : { left: number; top: number; right: number; bottom: number } }> {
  const sourcePath = path.join(process.cwd(), ".local-media", "orders", "scene-plates", "garden-water-repair", "plate.png");
  const sourceBytes = await readFile(sourcePath);
  const info = await stat(sourcePath);
  const decoded = await sharp(sourceBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const selected = selectTricolorAccessoryMask(new Uint8Array(decoded.data), decoded.info.width, decoded.info.height);
  if (!selected) return { ok: false };
  await mkdir(path.join(process.cwd(), ".local-media", "orders", "comparisons"), { recursive: true });
  const maskPng = await sharp(Buffer.from(selected.mask), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toBuffer();
  await writeFile(path.join(process.cwd(), ".local-media", "orders", "comparisons", "hair-mask.png"), maskPng);
  const marked = new Uint8Array(decoded.data);
  for (let index = 0; index < selected.mask.length; index += 4) {
    if (selected.mask[index] <= 127) continue;
    marked[index] = Math.round(marked[index] * 0.45 + 255 * 0.55);
    marked[index + 1] = Math.round(marked[index + 1] * 0.45);
    marked[index + 2] = Math.round(marked[index + 2] * 0.45);
  }
  await sharp(Buffer.from(marked), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(process.cwd(), ".local-media", "orders", "comparisons", "hair-overlay.png"));
  const crop = {
    left: selected.box.left,
    top: selected.box.top,
    width: selected.box.right - selected.box.left + 1,
    height: selected.box.bottom - selected.box.top + 1,
  };
  await sharp(sourceBytes).extract(crop).resize({ width: 480, kernel: "nearest" }).png().toFile(path.join(process.cwd(), ".local-media", "orders", "comparisons", "hair-crop.png"));
  await writeFile(path.join(process.cwd(), ".local-media", "orders", "comparisons", "hair-source.json"), JSON.stringify({
    sha256: createHash("sha256").update(sourceBytes).digest("hex"),
    width: decoded.info.width,
    height: decoded.info.height,
    bytes: info.size,
    type: "image/png",
    projectId: "local-episode-onder-de-lampen",
    versionId: "garden-water-repair",
    box: selected.box,
    method: selected.method,
    manual: false,
  }, null, 2));
  return { ok: true, box: selected.box };
}

export function trialDir(): string {
  return ROOT;
}
