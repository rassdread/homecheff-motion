/**
 * One local-owner mask for a small terrace in the bottom-right grass.
 * The approved opening stays the source. Nothing here runs until confirmTerraceEdit.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { TERRACE_ACCEPT_LABEL } from "@/lib/studio-2-layer-quote";
import { compareRgba, compositeRgba } from "@/lib/studio-2-pixel-protect";
import { geminiListPriceUsd } from "@/lib/studio-2-masked-edit";
import { LOCAL_TEST_CUSTOMER_EMAIL, localTestCustomerAllowed } from "@/server/auth/local-test-customer";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";

const PROJECT_ID = "local-episode-onder-de-lampen";
const SOURCE = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "protected.png");
const PREVIEW = path.join(process.cwd(), ".local-media", "orders", "approved-opening");
const ROOT = path.join(PREVIEW, "terrace");

const INSTRUCTION = [
  "Add only a small natural paved terrace in the masked bottom-right grass.",
  "Use light grey to anthracite Dutch garden tiles, with realistic joints and the existing light and shadows.",
  "Keep a small natural strip of grass between the front flower pot and the new paving.",
  "Let the grass meet the tiles naturally. The paving continues off the right edge.",
  "Do not add furniture or decorations.",
  "Do not change any person, plant, pot, watering can, water, fence, or framing.",
  "Keep the image at 1530 by 2720 pixels.",
].join(" ");

export function terraceEditAllowed(input: {
  localFixture: boolean;
  localDatabase: boolean;
  localHost: boolean;
  ownerEmail: string;
  projectId: string;
  label: string;
}): boolean {
  return input.localFixture && input.localDatabase && input.localHost
    && input.ownerEmail === LOCAL_TEST_CUSTOMER_EMAIL
    && input.projectId === PROJECT_ID
    && input.label === TERRACE_ACCEPT_LABEL;
}

export function buildTerraceMask(width: number, height: number): Uint8Array {
  const selected = new Uint8Array(width * height);
  for (let y = 2348; y < height; y += 1) {
    const left = Math.max(620, 1040 - Math.round((y - 2300) * 1.15));
    for (let x = left; x < width; x += 1) selected[y * width + x] = 1;
  }
  const mask = new Uint8Array(width * height * 4);
  for (let index = 0; index < selected.length; index += 1) {
    const value = selected[index] ? 255 : 0;
    const offset = index * 4;
    mask[offset] = value;
    mask[offset + 1] = value;
    mask[offset + 2] = value;
    mask[offset + 3] = 255;
  }
  return mask;
}

export async function writeTerracePreview(): Promise<{ maskPixels: number; share: number }> {
  const source = await readFile(SOURCE);
  const decoded = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = new Uint8Array(decoded.data);
  const mask = buildTerraceMask(decoded.info.width, decoded.info.height);
  let maskPixels = 0;
  const preview = new Uint8Array(rgba);
  const layer = new Uint8Array(decoded.info.width * decoded.info.height * 4);
  for (let index = 0; index < decoded.info.width * decoded.info.height; index += 1) {
    if (mask[index * 4] <= 127) continue;
    maskPixels += 1;
    const offset = index * 4;
    preview[offset] = 255;
    preview[offset + 1] = 0;
    preview[offset + 2] = 0;
    layer[offset + 3] = 255;
  }
  await mkdir(PREVIEW, { recursive: true });
  const raw = { width: decoded.info.width, height: decoded.info.height, channels: 4 as const };
  await sharp(Buffer.from(mask), { raw }).png().toFile(path.join(PREVIEW, "terrace-mask.png"));
  await sharp(Buffer.from(layer), { raw }).png().toFile(path.join(PREVIEW, "terrace-layer.png"));
  await sharp(Buffer.from(preview), { raw }).png().toFile(path.join(PREVIEW, "terrace-full.png"));
  await sharp(Buffer.from(preview), { raw })
    .extract({ left: 620, top: 2200, width: 910, height: 520 })
    .png()
    .toFile(path.join(PREVIEW, "terrace-crop.png"));
  await writeFile(path.join(PREVIEW, "terrace-plan.json"), JSON.stringify({
    status: "prepared",
    ordered: false,
    base: "protected.png",
    mask: "terrace-mask.png",
    layer: "terrace-layer.png",
    share: maskPixels / (decoded.info.width * decoded.info.height),
    grassStrip: "Tussen de voorste bloempot en de bestrating blijft een kleine strook gras.",
    path: "Het zichtbare stuk rechtsonder is het begin van een terras dat buiten beeld naar rechts doorloopt, richting de achterdeur en het atelier.",
    entrance: "DESIGNER komt vanaf de rechterzijde over deze bestrating aan.",
    departure: "De drie personages gebruiken dezelfde route terug.",
    audio: "Audioversie 4 blijft ongewijzigd. Hakken op steen horen pas bij een latere geluidsopdracht.",
  }, null, 2));
  return { maskPixels, share: maskPixels / (decoded.info.width * decoded.info.height) };
}

export async function confirmTerraceEdit(input: {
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
  selectionApproved?: boolean;
}) {
  if (!terraceEditAllowed({ ...input, label: input.confirmedLabel })) {
    return { status: 403, body: { ok: false, code: "NOT_THE_LOCAL_OWNER", sent: false, providerRequests: 0 } };
  }
  if (input.selectionApproved !== true) {
    return { status: 409, body: { ok: false, code: "SELECTION_AWAITING_REVIEW", sent: false, providerRequests: 0 } };
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!input.fetchImpl && !key) {
    return { status: 500, body: { ok: false, code: "KEY_MISSING", sent: false, providerRequests: 0 } };
  }
  const root = input.root ?? ROOT;
  const sourceFile = input.sourceFile ?? SOURCE;
  await mkdir(root, { recursive: true });
  const source = await readFile(sourceFile);
  const record = {
    id: "phase-51f33-terrace",
    ownerId: input.ownerId,
    projectId: input.projectId,
    sourceHash: createHash("sha256").update(source).digest("hex"),
    sourceFile: "protected.png",
    model: "gemini-nano-banana-3",
    thinkingLevel: "minimal",
    imageSize: "2K",
    aspectRatio: "9:16",
    providerRequests: 1,
    retries: 0,
    status: "RUNNING",
    sent: true,
    startedAt: new Date().toISOString(),
  };
  try {
    await writeFile(path.join(root, "record.json"), JSON.stringify(record, null, 2), { flag: "wx" });
  } catch {
    return { status: 200, body: { ok: true, duplicate: true, sent: false, providerRequests: 0 } };
  }
  const decoded = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = new Uint8Array(decoded.data);
  const mask = buildTerraceMask(decoded.info.width, decoded.info.height);
  await sharp(Buffer.from(mask), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(root, "mask.png"));
  const payload = {
    model: "gemini-nano-banana-3",
    input: [
      { type: "image", mime_type: "image/png", data: source.toString("base64"), annotations: [{ type: "image_metadata", reference_type: "base_image" }] },
      { type: "image", mime_type: "image/png", data: (await readFile(path.join(root, "mask.png"))).toString("base64"), annotations: [{ type: "image_metadata", reference_type: "mask" }] },
      { type: "text", text: INSTRUCTION },
    ],
    response_modalities: ["image"],
    response_format: { type: "image", mime_type: "image/png", aspect_ratio: "9:16", image_size: "2K" },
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
      signal: AbortSignal.timeout(180000),
    });
  } catch {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", retry: false, processingMs: Date.now() - started }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, retry: false, providerRequests: 1 } };
  }
  if (!response.ok) {
    const status = response.status >= 500 ? "UNCLEAR" : "REJECTED_BEFORE_IMAGE";
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status, retry: false, httpStatus: response.status }, null, 2));
    return { status: response.status, body: { ok: false, code: status, sent: true, retry: false, providerRequests: 1 } };
  }
  const body = await response.json() as Record<string, unknown>;
  const images = collectImages(body);
  const last = images.at(-1);
  if (!last) {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", retry: false }, null, 2));
    return { status: 502, body: { ok: false, code: "NO_IMAGE", sent: true, retry: false, providerRequests: 1 } };
  }
  const raw = Buffer.from(last, "base64");
  await writeFile(path.join(root, "raw.png"), raw);
  const edited = await sharp(raw).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sameSize = edited.info.width === decoded.info.width && edited.info.height === decoded.info.height;
  let protectedFile = false;
  let outsideChanged: number | null = null;
  if (sameSize) {
    const restored = compositeRgba(rgba, new Uint8Array(edited.data), mask, decoded.info.width, decoded.info.height);
    const compared = compareRgba(rgba, restored.image, mask, decoded.info.width, decoded.info.height);
    outsideChanged = compared.outsideChanged;
    if (restored.report.protectedChanged === 0 && compared.outsideChanged === 0) {
      await sharp(Buffer.from(restored.image), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(root, "result.png"));
      protectedFile = true;
    }
  }
  const usage = (body.usage ?? {}) as Record<string, unknown>;
  const priced = geminiListPriceUsd({
    inputTokens: numberAt(usage, ["total_input_tokens", "input_tokens"]),
    outputImageTokens: numberAt(usage, ["output_image_tokens"]),
    outputTextTokens: numberAt(usage, ["output_text_tokens"]),
    thinkingTokens: numberAt(usage, ["total_thought_tokens", "thinking_tokens"]),
  });
  await writeFile(path.join(root, "record.json"), JSON.stringify({
    ...record,
    status: protectedFile ? "COMPLETED" : "SIZE_OR_PROTECTION_FAILED",
    sameSize,
    outsideChanged,
    protectedFile,
    calculatedUsd: priced.usd,
    invoicedUsd: null,
    processingMs: Date.now() - started,
    retry: false,
  }, null, 2));
  return { status: 200, body: { ok: protectedFile, sent: true, providerRequests: 1, sameSize, outsideChanged, protectedFile, calculatedUsd: priced.usd } };
}

function numberAt(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number") return value;
  }
  return undefined;
}

function collectImages(value: unknown): string[] {
  const found: string[] = [];
  walk(value, found);
  return found;
}

function walk(value: unknown, found: string[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, found);
    return;
  }
  const record = value as Record<string, unknown>;
  const type = record.type;
  if (typeof type === "string" && type !== "model_output" && type !== "image" && record.content) return;
  const data = record.data;
  const mime = String(record.mime_type ?? record.mimeType ?? "");
  if (typeof data === "string" && data.length > 8 && mime.startsWith("image/")) found.push(data);
  for (const entry of Object.values(record)) {
    if (entry && typeof entry === "object") walk(entry, found);
  }
}

export function localTerraceGate(request: Request, email: string) {
  let localDatabase = false;
  try {
    assertLocalTestDatabase();
    localDatabase = true;
  } catch {
    localDatabase = false;
  }
  return {
    localFixture: localCreativeFixtureEnabled(),
    localDatabase,
    localHost: localTestCustomerAllowed({ host: request.headers.get("host"), forwardedHost: request.headers.get("x-forwarded-host") }),
    ownerEmail: email,
    projectId: PROJECT_ID,
    label: TERRACE_ACCEPT_LABEL,
  };
}
