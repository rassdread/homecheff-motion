/**
 * One approved full opening scene.
 * A record of any status is never sent again. A rejected plant layer is not a reference.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readContinuityRequest } from "@/lib/studio-2-continuity";
import { estimateFullSceneUsd } from "@/lib/studio-2-production-method";
import { geminiListPriceUsd } from "@/lib/studio-2-masked-edit";

const TRIAL_ID = "phase-51f25-garden";
const ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", TRIAL_ID);
const AUTHORIZED = "nee dit ziet er niet goed uit. maak die tuin opnieuw. rasta staat vrolijk zijn vijf grote wietplanten water te geven, ongeveer tot zijn borst of schouders. cheff staat erbij. laat ze er verder hetzelfde uitzien.";

type TrialStatus = "RUNNING" | "COMPLETED" | "UNCLEAR" | "REJECTED_BEFORE_IMAGE" | "FAILED";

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

export function sceneTrialDir(): string {
  return ROOT;
}

export function openingSceneBrief(): string {
  return [
    "Create one new vertical photograph. This is a new scene, not an edit of a previous picture.",
    "Image 1 is Rasta's identity: the same face, skin, beard, body, olive overshirt, white shirt, navy trousers, white sneakers and the small white emblem on the chest. Ignore the plain studio background. His hair is long natural dark dreadlocks, with no clip, no colored accessory and no jewelry.",
    "Image 2 is only his corrected hair and face. Use it for the dreadlocks. Ignore every plant, flower and background pixel in that crop.",
    "Image 3 is CHEFF's identity: the same face, broad body, white chef hat, white shirt, green apron, navy trousers, black shoes and white gloves. Ignore the studio background. Do not copy any printed words. The apron in the scene is plain green.",
    "Image 4 is the garden environment only: wooden fence, green lawn, hydrangeas, daylight and trees. Do not copy any person from it. Do not copy any small plants from it.",
    "The garden is a sunny, photoreal Dutch back garden. Only the two mascots are stylized 3D characters. Grass, wood, flowers and leaves stay photographic, not plastic and not a drawn world.",
    "Rasta stands relaxed and cheerful beside one garden bed on the left. He looks at the plants. He has not seen anyone arriving. He waters the bed with a metal watering can held in a natural hand. Fingers, wrist and elbow connect to the can. The can and the water stream stay in front of the plants and do not pass through an arm, clothing or a stem. Water falls from the spout into the bed.",
    "Exactly five separate mature cannabis plants grow in that one bed. Each plant has its own stem and a different natural shape. Their tops reach about Rasta's chest to his shoulders. No sixth plant in the foreground, along the fence or in the background. No small leftover plants in the bed. No bouquet and no loose branches in his hands.",
    "CHEFF stands on the grass on the other side, watching with mild interest. Their bodies do not merge. DESIGNER and any other person stay out of frame.",
    "Camera: a little wider than the old tight watering photo, about human eye level, vertical 9:16. Heads, feet and the whole bed stay inside the frame with margin. No extreme wide angle, no strong background blur, no text, no subtitles, no logo and no watermark.",
  ].join(" ");
}

export async function prepareOpeningReferences(): Promise<{ inputImages: number; excluded: string[] }> {
  const feather = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f22-hair", "improved-feather.png");
  const rasta = path.join(process.cwd(), ".local-media", "cmxs0o6w50000dh5miesiz8h9", "e654705104d3abaf76f3da3f26294070c5b33c0b6346f1a99df5ad2972e6902c.png");
  const cheff = path.join(process.cwd(), ".local-media", "orders", "references", "cheff-original.png");
  await mkdir(path.join(ROOT, "references"), { recursive: true });
  await sharp(rasta).resize({ height: 960, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(path.join(ROOT, "references", "rasta-identity.jpg"));
  await sharp(feather).extract({ left: 150, top: 140, width: 380, height: 400 }).jpeg({ quality: 86 }).toFile(path.join(ROOT, "references", "rasta-hair.jpg"));
  await sharp(cheff).resize({ height: 960, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(path.join(ROOT, "references", "cheff-identity.jpg"));
  const top = await sharp(feather).extract({ left: 0, top: 0, width: 1024, height: 170 }).png().toBuffer();
  const fenceTile = await sharp(feather).extract({ left: 0, top: 390, width: 200, height: 110 }).png().toBuffer();
  const fence = await sharp({ create: { width: 1024, height: 110, channels: 3, background: "#6b4a2a" } })
    .composite([0, 200, 400, 600, 800].map((left) => ({ input: fenceTile, left, top: 0 })))
    .png()
    .toBuffer();
  const lawn = await sharp(feather).extract({ left: 0, top: 1340, width: 1024, height: 196 }).png().toBuffer();
  await sharp({ create: { width: 1024, height: 476, channels: 3, background: "#6f8f45" } })
    .composite([
      { input: top, top: 0, left: 0 },
      { input: fence, top: 170, left: 0 },
      { input: lawn, top: 280, left: 0 },
    ])
    .jpeg({ quality: 82 })
    .toFile(path.join(ROOT, "references", "garden-environment.jpg"));
  const excluded = [
    "phase-51f24-plants/composite-water.png",
    "phase-51f24-plants/raw.png",
    "orders/references/garden-request.jpg",
    "scene-garden-water-repair",
  ];
  const roles = [
    { file: "rasta-identity.jpg", role: "Rasta identity, face, body and clothing. Not a pose to copy." },
    { file: "rasta-hair.jpg", role: "Corrected dreadlocks only. Plants in the source plate were cropped out." },
    { file: "cheff-identity.jpg", role: "CHEFF identity. Printed apron text must not be copied." },
    { file: "garden-environment.jpg", role: "Fence, hydrangeas, lawn and daylight. No people." },
  ];
  await writeFile(path.join(ROOT, "references.json"), JSON.stringify({ roles, excluded, rejectedComposite: "phase-51f24-plants/composite-water.png" }, null, 2));
  return { inputImages: roles.length, excluded };
}

export async function runApprovedOpeningScene(input: { confirmed: boolean; projectId: string; message: string; ownerEmail: string }) {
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
  await mkdir(ROOT, { recursive: true });
  let existing: { status?: TrialStatus } | null = null;
  try {
    existing = JSON.parse(await readFile(path.join(ROOT, "record.json"), "utf8")) as { status?: TrialStatus };
  } catch {
    existing = null;
  }
  if (existing) {
    return { status: 200, body: { ok: true, duplicate: true, sent: false, ordered: false, providerRequests: 0 } };
  }
  const prepared = await prepareOpeningReferences();
  const estimate = estimateFullSceneUsd(prepared.inputImages);
  if (!estimate.withinCeiling) {
    return { status: 400, body: { ok: false, code: "OVER_CEILING", sent: false, ordered: false, highUsd: estimate.highUsd } };
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false, ordered: false } };
  const record = {
    id: TRIAL_ID,
    status: "RUNNING" as TrialStatus,
    providerRequests: 1,
    generations: 0,
    projectId: input.projectId,
    model: "gemini-nano-banana-3",
    apiVersion: "v1beta",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    requestKind: "full-scene-with-references",
    inputImages: prepared.inputImages,
    thinkingLevel: "medium",
    imageSize: "2K",
    aspectRatio: "9:16",
    method: reading.method,
    productionMethod: reading.productionMethod ?? "full-regeneration",
    ownerEmail: input.ownerEmail,
    customerSentence: input.message,
    estimate,
    startedAt: new Date().toISOString(),
    invoicedUsd: null as null,
    calculatedUsd: null as number | null,
  };
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify(record, null, 2));
  const files = ["rasta-identity.jpg", "rasta-hair.jpg", "cheff-identity.jpg", "garden-environment.jpg"];
  const inputParts = [];
  for (const file of files) {
    const bytes = await readFile(path.join(ROOT, "references", file));
    inputParts.push({ type: "image", mime_type: "image/jpeg", data: bytes.toString("base64") });
  }
  inputParts.push({ type: "text", text: openingSceneBrief() });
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
    const status: TrialStatus = response.status >= 500 ? "UNCLEAR" : "REJECTED_BEFORE_IMAGE";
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
