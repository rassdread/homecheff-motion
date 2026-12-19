/**
 * One authorized repair of the rejected full opening.
 * A record of any status is never sent again. The composition sketch is not sent.
 */

import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readContinuityRequest } from "@/lib/studio-2-continuity";
import { estimateFullSceneUsd } from "@/lib/studio-2-production-method";
import { geminiListPriceUsd } from "@/lib/studio-2-masked-edit";

const TRIAL_ID = "phase-51f26-garden";
const PREVIOUS_ID = "phase-51f25-garden";
const ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", TRIAL_ID);
const PREVIOUS = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", PREVIOUS_ID);
const AUTHORIZED = "ze zijn nog steeds te klein. zet vier grote planten naast elkaar en de vijfde iets ervoor. rasta geeft alleen die ene water. ze moeten echt ongeveer tot zijn schouders komen. laat cheff er gewoon bij staan.";

function normalize(value: string): string {
  return value.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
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

export function openingRepairDir(): string {
  return ROOT;
}

export function openingRepairBrief(): string {
  return [
    "Create a high-quality cinematic vertical 9:16 scene in a photorealistic sunny Dutch backyard.",
    "Preserve the exact identities and established clothing of the two supplied stylized 3D mascot characters.",
    "The scene contains exactly FIVE individually recognizable large mature cannabis plants in five separate pots.",
    "FOUR plants stand next to each other in a clearly separated row in the background garden area.",
    "ONE additional plant stands slightly forward beside the dreadlocked character.",
    "The total number of plants is exactly five. Four in the back plus one in the foreground.",
    "All five plants are large and approximately as tall as the dreadlocked character's shoulders when measured from ground level.",
    "The dreadlocked character is happily watering ONLY the single foreground plant with a realistic metal watering can.",
    "He is standing beside the plant and looking at it with a cheerful, proud expression.",
    "The chef character stands nearby, watching him. Keep the characters' faces clearly visible.",
    "All five individual pots and plants should be visually distinguishable.",
    "Use realistic perspective, natural contact shadows, accurate depth relationships and believable physical interaction.",
    "Keep the environment, vegetation, water, watering can and materials photorealistic.",
    "Only the two established mascot characters are stylized 3D characters.",
    "No additional cannabis plants anywhere in the image. No extra character.",
    "No hair accessories on the dreadlocked character. No colored chef-hat-shaped hair clip.",
    "No additional props. No small duplicate plants. No text or watermark.",
    "No artificial pasted appearance. No impossible intersections between plants, arms, hands, clothing and watering can.",
    "Use the supplied references for identity, clothing and garden light only.",
    "Create a completely new spatial composition. Do not copy the scale, spacing or camera of any reference.",
    "Image 1 is the dreadlocked character's full identity and clothing. Ignore the studio background.",
    "Image 2 is his corrected face and dreadlocks. Ignore the garden behind him. There is no hair accessory.",
    "Image 3 is the chef's full identity. Do not copy printed words. The apron in the scene is plain green.",
    "Image 4 is the chef's face in daylight. Use it for identity and light, not for cropping him.",
    "Image 5 is the garden: fence, lawn, hydrangeas and daylight. Do not copy any person or any potted plant from it.",
    "Leave little empty sky. Keep heads, feet and all five pots inside the frame.",
  ].join(" ");
}

export async function prepareOpeningRepair(): Promise<{ inputImages: number; sketchSent: false }> {
  const scene = path.join(PREVIOUS, "scene.png");
  const rasta = path.join(process.cwd(), ".local-media", "cmxs0o6w50000dh5miesiz8h9", "e654705104d3abaf76f3da3f26294070c5b33c0b6346f1a99df5ad2972e6902c.png");
  const cheff = path.join(process.cwd(), ".local-media", "orders", "references", "cheff-original.png");
  const garden = path.join(PREVIOUS, "references", "garden-environment.jpg");
  await mkdir(path.join(ROOT, "references"), { recursive: true });
  await sharp(rasta).resize({ height: 960, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(path.join(ROOT, "references", "rasta-identity.jpg"));
  await sharp(scene).extract({ left: 40, top: 280, width: 720, height: 770 }).jpeg({ quality: 84 }).toFile(path.join(ROOT, "references", "rasta-face.jpg"));
  await sharp(cheff).resize({ height: 960, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(path.join(ROOT, "references", "cheff-identity.jpg"));
  await sharp(scene).extract({ left: 1050, top: 780, width: 480, height: 400 }).jpeg({ quality: 84 }).toFile(path.join(ROOT, "references", "cheff-light.jpg"));
  await copyFile(garden, path.join(ROOT, "references", "garden-environment.jpg"));
  const block = async (width: number, height: number, color: string) => sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer();
  await sharp({ create: { width: 720, height: 1280, channels: 3, background: "#d7ecf8" } })
    .composite([
      { input: await block(70, 520, "#2f6b32"), left: 70, top: 620 },
      { input: await block(70, 500, "#347438"), left: 180, top: 640 },
      { input: await block(70, 520, "#2b6230"), left: 290, top: 620 },
      { input: await block(70, 490, "#3b7d3d"), left: 400, top: 650 },
      { input: await block(110, 560, "#1d5524"), left: 70, top: 620 },
      { input: await block(130, 560, "#8a5a32"), left: 230, top: 620 },
      { input: await block(150, 520, "#f4f1ea"), left: 470, top: 660 },
    ])
    .png()
    .toFile(path.join(ROOT, "composition-sketch.png"));
  const roles = [
    { file: "rasta-identity.jpg", role: "Rasta identity and clothing. Not a pose or a plant scale." },
    { file: "rasta-face.jpg", role: "Corrected face and dreadlocks from the previous opening. No hair accessory." },
    { file: "cheff-identity.jpg", role: "CHEFF full identity. Do not copy apron text." },
    { file: "cheff-light.jpg", role: "CHEFF face in the garden light." },
    { file: "garden-environment.jpg", role: "Fence, lawn, hydrangeas and daylight. No people and no pots." },
  ];
  await writeFile(path.join(ROOT, "references.json"), JSON.stringify({
    roles,
    sketch: "composition-sketch.png",
    sketchSentToProvider: false,
    sketchReason: "Er is geen officiële referentierol die alleen de indeling gebruikt en lijnen uit het eindbeeld weglaat.",
    excluded: ["phase-51f25-garden/scene.png", "phase-51f24-plants/composite-water.png", "phase-51f24-plants/raw.png", "orders/references/garden-request.jpg"],
    composition: { totalObjectCount: 5, activeObjectCount: 1, supportingObjectCount: 4, arrangement: "row-plus-foreground", relativeObjectHeight: "shoulder" },
  }, null, 2));
  return { inputImages: roles.length, sketchSent: false };
}

export async function runApprovedOpeningRepair(input: { confirmed: boolean; projectId: string; message: string; ownerEmail: string }) {
  if (!input.confirmed || input.projectId !== "local-episode-onder-de-lampen") {
    return { status: 400, body: { ok: false, code: "NOT_CONFIRMED", sent: false, ordered: false } };
  }
  if (normalize(input.message) !== AUTHORIZED) {
    return { status: 400, body: { ok: false, code: "WRONG_SENTENCE", sent: false, ordered: false } };
  }
  const reading = readContinuityRequest(input.message, [
    { name: "Rasta", kind: "man" },
    { name: "DESIGNER", kind: "woman" },
    { name: "CHEFF", kind: "mascot" },
  ]);
  if (!reading || reading.method !== "full-regeneration" || reading.customerPays) {
    return { status: 400, body: { ok: false, code: "WRONG_METHOD", sent: false, ordered: false } };
  }
  let previous: { status?: string } | null = null;
  try {
    previous = JSON.parse(await readFile(path.join(PREVIOUS, "record.json"), "utf8")) as { status?: string };
  } catch {
    previous = null;
  }
  if (previous?.status !== "COMPLETED") {
    return { status: 400, body: { ok: false, code: "NO_PRIOR_SCENE", sent: false, ordered: false } };
  }
  await mkdir(ROOT, { recursive: true });
  try {
    await readFile(path.join(ROOT, "record.json"), "utf8");
    return { status: 200, body: { ok: true, duplicate: true, sent: false, ordered: false, providerRequests: 0 } };
  } catch {
    // The repair has not been sent.
  }
  const prepared = await prepareOpeningRepair();
  const estimate = estimateFullSceneUsd(prepared.inputImages);
  if (!estimate.withinCeiling) {
    return { status: 400, body: { ok: false, code: "OVER_CEILING", sent: false, ordered: false, highUsd: estimate.highUsd } };
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false, ordered: false } };
  const record = {
    id: TRIAL_ID,
    repairs: "phase-51f25-garden",
    attempt: 2,
    status: "RUNNING",
    providerRequests: 1,
    generations: 0,
    projectId: input.projectId,
    model: "gemini-nano-banana-3",
    apiVersion: "v1beta",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    requestKind: "full-scene-repair",
    inputImages: prepared.inputImages,
    thinkingLevel: "medium",
    imageSize: "2K",
    aspectRatio: "9:16",
    sketchSent: false,
    ownerEmail: input.ownerEmail,
    customerSentence: input.message,
    estimate,
    startedAt: new Date().toISOString(),
    invoicedUsd: null,
    calculatedUsd: null as number | null,
  };
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify(record, null, 2));
  const files = ["rasta-identity.jpg", "rasta-face.jpg", "cheff-identity.jpg", "cheff-light.jpg", "garden-environment.jpg"];
  const inputParts = [];
  for (const file of files) {
    inputParts.push({ type: "image", mime_type: "image/jpeg", data: (await readFile(path.join(ROOT, "references", file))).toString("base64") });
  }
  inputParts.push({ type: "text", text: openingRepairBrief() });
  const payload = {
    model: "gemini-nano-banana-3",
    input: inputParts,
    response_modalities: ["image"],
    response_format: { type: "image", mime_type: "image/png", aspect_ratio: "9:16", image_size: "2K" },
    generation_config: { thinking_level: "medium" },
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
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", finishedAt: new Date().toISOString(), processingMs: Date.now() - started, error: error instanceof Error ? error.name : "REQUEST_FAILED" }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, ordered: false, retry: false } };
  }
  const rawText = await response.text();
  const processingMs = Date.now() - started;
  if (!response.ok) {
    const status = response.status >= 500 ? "UNCLEAR" : "REJECTED_BEFORE_IMAGE";
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status, finishedAt: new Date().toISOString(), processingMs, error: `HTTP_${response.status}` }, null, 2));
    await writeFile(path.join(ROOT, "error-status.txt"), `HTTP ${response.status}\n${rawText.slice(0, 500).replace(key, "[redacted]")}`);
    return { status: response.status, body: { ok: false, code: status, sent: true, ordered: false, retry: false } };
  }
  const body = JSON.parse(rawText) as Record<string, unknown>;
  const images: string[] = [];
  walkImages(body, images);
  const last = images.at(-1);
  const usageRecord = (body.usage ?? body.usage_metadata ?? body.usageMetadata ?? {}) as Record<string, unknown>;
  const usage = {
    inputTokens: numberAt(usageRecord, ["input_tokens", "prompt_token_count", "promptTokenCount"]),
    outputTextTokens: numberAt(usageRecord, ["output_text_tokens", "candidates_token_count"]),
    outputImageTokens: numberAt(usageRecord, ["output_image_tokens", "image_token_count", "imageTokenCount"]),
    thinkingTokens: numberAt(usageRecord, ["thinking_tokens", "thoughts_token_count", "thoughtsTokenCount"]),
    totalTokens: numberAt(usageRecord, ["total_tokens", "total_token_count", "totalTokenCount"]),
  };
  await writeFile(path.join(ROOT, "usage.json"), JSON.stringify(usage));
  if (!last) {
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", usage, finishedAt: new Date().toISOString(), processingMs, error: "NO_IMAGE" }, null, 2));
    return { status: 502, body: { ok: false, code: "NO_IMAGE", sent: true, ordered: false, retry: false } };
  }
  const png = Buffer.from(last, "base64");
  await writeFile(path.join(ROOT, "scene.png"), png);
  const decoded = await sharp(png).metadata();
  const priced = geminiListPriceUsd({
    inputTokens: usage.inputTokens ?? undefined,
    outputTextTokens: usage.outputTextTokens ?? undefined,
    outputImageTokens: usage.outputImageTokens ?? undefined,
    thinkingTokens: usage.thinkingTokens ?? undefined,
  });
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify({
    ...record,
    status: "COMPLETED",
    generations: 1,
    usage,
    calculatedUsd: priced.usd,
    outputWidth: decoded.width ?? null,
    outputHeight: decoded.height ?? null,
    bytes: png.length,
    finishedAt: new Date().toISOString(),
    processingMs,
  }, null, 2));
  return { status: 200, body: { ok: true, sent: true, ordered: false, duplicate: false, processingMs, calculatedUsd: priced.usd, width: decoded.width ?? null, height: decoded.height ?? null } };
}
