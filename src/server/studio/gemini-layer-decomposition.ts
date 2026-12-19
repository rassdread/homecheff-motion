/**
 * One confirmed Gemini layer split.
 * A record of any status blocks a second send.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { geminiListPriceUsd } from "@/lib/studio-2-masked-edit";
import { CONFIRM_LABEL, collectModelOutputImages, developmentExceptionAllowed, LAMP_LAYER_PROMPT, layerDecompositionQuote, trialLedger } from "@/lib/studio-2-layer-quote";

const ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f30-layers");
const SOURCE = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "scene.png");

export function layerTrialDir(): string {
  return ROOT;
}

export async function confirmLayerTrial(input: {
  confirmedLabel: string;
  projectId: string;
  fetchImpl?: typeof fetch;
  root?: string;
  sourceFile?: string;
  sendGate?: boolean;
}) {
  const quote = layerDecompositionQuote();
  if (input.confirmedLabel !== CONFIRM_LABEL || input.projectId !== "local-episode-onder-de-lampen") {
    return { status: 400, body: { ok: false, code: "NOT_CONFIRMED", sent: false, quote } };
  }
  const maySend = input.root && input.sendGate === true ? true : quote.sendAllowed;
  if (!maySend) {
    return { status: 409, body: { ok: false, code: "NO_RELIABLE_CEILING", sent: false, providerRequests: 0, quote } };
  }
  const root = input.root ?? ROOT;
  await mkdir(root, { recursive: true });
  try {
    await readFile(path.join(root, "record.json"), "utf8");
    return { status: 200, body: { ok: true, duplicate: true, sent: false, quote } };
  } catch {
    // This trial has not been sent.
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!input.fetchImpl && !key) {
    return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false, quote } };
  }
  const record = {
    id: "phase-51f30-layers",
    status: "RUNNING",
    providerRequests: 1,
    quote,
    ledger: trialLedger(quote, null),
    startedAt: new Date().toISOString(),
  };
  await writeFile(path.join(root, "record.json"), JSON.stringify(record, null, 2));
  const source = await readFile(input.sourceFile ?? SOURCE);
  const payload = {
    model: "gemini-nano-banana-3",
    input: [
      { type: "image", mime_type: "image/png", data: source.toString("base64") },
      { type: "text", text: LAMP_LAYER_PROMPT },
    ],
    response_modalities: ["image"],
    response_format: { type: "image", mime_type: "image/png", aspect_ratio: "9:16", image_size: "1K" },
    generation_config: { thinking_level: "minimal" },
  };
  const sender = input.fetchImpl ?? fetch;
  const started = Date.now();
  let response: Response;
  try {
    response = await sender("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-goog-api-key": key } : {}) },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(300000),
    });
  } catch {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", sent: true, retry: false, processingMs: Date.now() - started }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, retry: false, quote } };
  }
  if (!response.ok) {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "REJECTED_BEFORE_IMAGE", sent: true, retry: false, httpStatus: response.status }, null, 2));
    return { status: response.status, body: { ok: false, code: "REJECTED_BEFORE_IMAGE", sent: true, retry: false, quote } };
  }
  const body = await response.json() as Record<string, unknown>;
  const names = await saveReturnedLayers(body, root);
  const usage = (body.usage ?? {}) as Record<string, unknown>;
  await writeFile(path.join(root, "record.json"), JSON.stringify({
    ...record,
    status: names.length > 0 ? "COMPLETED" : "UNCLEAR",
    sent: true,
    savedLayers: names,
    usage,
    ledger: trialLedger(quote, null),
    finishedAt: new Date().toISOString(),
    processingMs: Date.now() - started,
  }, null, 2));
  return { status: names.length > 0 ? 200 : 502, body: { ok: names.length > 0, sent: true, savedLayers: names.length, quote } };
}

export async function saveReturnedLayers(body: unknown, root = ROOT): Promise<string[]> {
  const images = collectModelOutputImages(body);
  await mkdir(root, { recursive: true });
  const names: string[] = [];
  for (const [index, data] of images.entries()) {
    const name = `layer-${index}.png`;
    await writeFile(path.join(root, name), Buffer.from(data, "base64"));
    names.push(name);
  }
  return names;
}

export async function sourceSceneExists(): Promise<boolean> {
  try {
    await readFile(SOURCE);
    return true;
  } catch {
    return false;
  }
}

const DEVELOPMENT_ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f31-layers");

export function developmentLayerDir(): string {
  return DEVELOPMENT_ROOT;
}

function usageNumber(usage: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = usage[key];
    if (typeof value === "number") return value;
  }
  return undefined;
}

export function priceProviderUsage(usage: Record<string, unknown>) {
  const inputTokens = usageNumber(usage, ["total_input_tokens", "input_tokens", "prompt_token_count"]);
  const thinkingTokens = usageNumber(usage, ["total_thought_tokens", "thoughts_token_count", "thinking_tokens"]);
  const outputImageTokens = usageNumber(usage, ["output_image_tokens", "image_output_tokens"]);
  const outputTextTokens = usageNumber(usage, ["output_text_tokens", "text_output_tokens"]);
  const priced = geminiListPriceUsd({ inputTokens, thinkingTokens, outputImageTokens, outputTextTokens });
  return {
    inputTokens: inputTokens ?? null,
    thinkingTokens: thinkingTokens ?? null,
    outputImageTokens: outputImageTokens ?? null,
    outputTextTokens: outputTextTokens ?? null,
    totalTokens: usageNumber(usage, ["total_tokens"]) ?? null,
    calculatedUsd: priced.usd,
    invoicedUsd: null,
    unknown: priced.unknown,
  };
}

export async function confirmDevelopmentLayerTrial(input: {
  confirmedLabel: string;
  projectId: string;
  ownerEmail: string;
  ownerId: string;
  localFixture: boolean;
  localDatabase: boolean;
  localHost: boolean;
  fetchImpl?: typeof fetch;
  root?: string;
  sourceFile?: string;
}) {
  const quote = layerDecompositionQuote();
  const allowed = developmentExceptionAllowed({
    localFixture: input.localFixture,
    localDatabase: input.localDatabase,
    localHost: input.localHost,
    ownerEmail: input.ownerEmail,
    projectId: input.projectId,
    label: input.confirmedLabel,
  });
  if (!allowed) {
    return { status: 403, body: { ok: false, code: "NOT_THE_LOCAL_OWNER", sent: false, providerRequests: 0, quote } };
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!input.fetchImpl && !key) {
    return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false, providerRequests: 0, quote } };
  }
  const root = input.root ?? DEVELOPMENT_ROOT;
  const sourceFile = input.sourceFile ?? SOURCE;
  await mkdir(root, { recursive: true });
  const source = await readFile(sourceFile);
  const sourceHash = createHash("sha256").update(source).digest("hex");
  const promptHash = createHash("sha256").update(LAMP_LAYER_PROMPT).digest("hex");
  const record = {
    id: "phase-51f31-layers",
    kind: "local-development-exception",
    ownerId: input.ownerId,
    ownerEmail: input.ownerEmail,
    projectId: input.projectId,
    sourceHash,
    promptHash,
    model: "gemini-nano-banana-3",
    imageSize: "1K",
    thinkingLevel: "minimal",
    aspectRatio: "9:16",
    providerRequests: 1,
    retries: 0,
    variableCostAccepted: true,
    knownMaximumUsd: quote.knownMaximumUsd,
    indicativeBudgetUsd: quote.budgetUsd,
    hardGuarantee: false,
    status: "RUNNING",
    sent: true,
    startedAt: new Date().toISOString(),
  };
  try {
    await writeFile(path.join(root, "record.json"), JSON.stringify(record, null, 2), { flag: "wx" });
  } catch {
    return { status: 200, body: { ok: true, duplicate: true, sent: false, providerRequests: 0, quote } };
  }
  const payload = {
    model: "gemini-nano-banana-3",
    input: [
      { type: "image", mime_type: "image/png", data: source.toString("base64") },
      { type: "text", text: LAMP_LAYER_PROMPT },
    ],
    response_modalities: ["image"],
    response_format: { type: "image", mime_type: "image/png", aspect_ratio: "9:16", image_size: "1K" },
    generation_config: { thinking_level: "minimal" },
  };
  const sender = input.fetchImpl ?? fetch;
  const started = Date.now();
  let response: Response;
  try {
    response = await sender("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-goog-api-key": key } : {}) },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(300000),
    });
  } catch {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", retry: false, processingMs: Date.now() - started }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, retry: false, providerRequests: 1, quote } };
  }
  const rawText = await response.text();
  const processingMs = Date.now() - started;
  if (!response.ok) {
    const status = response.status >= 500 ? "UNCLEAR" : "REJECTED_BEFORE_IMAGE";
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status, retry: false, processingMs, httpStatus: response.status }, null, 2));
    return { status: response.status, body: { ok: false, code: status, sent: true, retry: false, providerRequests: 1, quote } };
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", retry: false, processingMs }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, retry: false, providerRequests: 1, quote } };
  }
  const names = await saveReturnedLayers(body, root);
  const usage = priceProviderUsage((body.usage ?? {}) as Record<string, unknown>);
  const review = await reviewSavedLayers(root, names);
  await writeFile(path.join(root, "review.json"), JSON.stringify(review, null, 2));
  await writeFile(path.join(root, "record.json"), JSON.stringify({
    ...record,
    status: names.length > 0 ? "COMPLETED" : "UNCLEAR",
    savedLayers: names,
    usage,
    ledger: trialLedger(quote, usage.calculatedUsd),
    review,
    finishedAt: new Date().toISOString(),
    processingMs,
    retry: false,
  }, null, 2));
  return {
    status: names.length > 0 ? 200 : 502,
    body: {
      ok: names.length > 0,
      sent: true,
      providerRequests: 1,
      savedLayers: names.length,
      processingMs,
      usage,
      review,
      quote,
    },
  };
}

export type LayerInspection = {
  file: string;
  width: number | null;
  height: number | null;
  hasAlpha: boolean;
  transparentRatio: number | null;
  opaqueRatio: number | null;
};

export async function reviewSavedLayers(root: string, names: string[]) {
  const layers: LayerInspection[] = [];
  for (const file of names) {
    layers.push(await inspectLayer(path.join(root, file), file));
  }
  const defects: string[] = [];
  const base = layers[0];
  if (!base?.width || !base.height) defects.push("De eerste laag is geen leesbare afbeelding.");
  for (const layer of layers.slice(1)) {
    if (layer.width !== base?.width || layer.height !== base?.height) defects.push(`${layer.file} heeft een andere afmeting dan de eerste laag.`);
    if (!layer.hasAlpha || (layer.transparentRatio ?? 0) < 0.02) defects.push(`${layer.file} heeft geen duidelijke transparantie.`);
  }
  if (base && (base.opaqueRatio ?? 0) < 0.9) defects.push("De achtergrondlaag is niet grotendeels dekkend.");
  const sameSize = layers.every((layer) => layer.width === base?.width && layer.height === base?.height && layer.width);
  const plantLayerIdentified = names.length === 4;
  if (!plantLayerIdentified) defects.push("De plantenlaag is niet als vierde van vier lagen herkend.");
  let reconstruction = false;
  let withoutPlants = false;
  if (sameSize && names.length > 0) {
    reconstruction = await stackLayers(root, names, "reconstruction.png");
    if (plantLayerIdentified) withoutPlants = await stackLayers(root, names.slice(0, 3), "without-plants.png");
  }
  return {
    layers,
    transparentLayers: layers.filter((layer, index) => index > 0 && layer.hasAlpha && (layer.transparentRatio ?? 0) >= 0.02).length,
    reconstruction,
    withoutPlants,
    plantLayerIdentified,
    automaticBodyCheck: "niet automatisch beoordeeld",
    defects,
  };
}

async function inspectLayer(file: string, name: string): Promise<LayerInspection> {
  try {
    const meta = await sharp(file).metadata();
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let transparent = 0;
    let opaque = 0;
    const pixels = info.width * info.height;
    for (let index = 3; index < data.length; index += 4) {
      const alpha = data[index] ?? 0;
      if (alpha < 16) transparent += 1;
      if (alpha > 240) opaque += 1;
    }
    return {
      file: name,
      width: meta.width ?? null,
      height: meta.height ?? null,
      hasAlpha: meta.hasAlpha === true,
      transparentRatio: pixels > 0 ? transparent / pixels : null,
      opaqueRatio: pixels > 0 ? opaque / pixels : null,
    };
  } catch {
    return { file: name, width: null, height: null, hasAlpha: false, transparentRatio: null, opaqueRatio: null };
  }
}

async function stackLayers(root: string, names: string[], target: string): Promise<boolean> {
  try {
    await sharp(path.join(root, names[0] ?? ""))
      .composite(names.slice(1).map((name) => ({ input: path.join(root, name), left: 0, top: 0 })))
      .png()
      .toFile(path.join(root, target));
    return true;
  } catch {
    return false;
  }
}
