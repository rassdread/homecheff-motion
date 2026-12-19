/**
 * One local-owner mask edit: the extra pot between Rasta's legs.
 * Pixels outside that mask are copied back from the approved original.
 */

import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { POT_ACCEPT_LABEL } from "@/lib/studio-2-layer-quote";
import { compareRgba, compositeRgba } from "@/lib/studio-2-pixel-protect";
import { geminiListPriceUsd } from "@/lib/studio-2-masked-edit";
import { LOCAL_TEST_CUSTOMER_EMAIL, localTestCustomerAllowed } from "@/server/auth/local-test-customer";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";

const PROJECT_ID = "local-episode-onder-de-lampen";
const SOURCE = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "scene.png");
const ROOT = path.join(process.cwd(), ".local-media", "orders", "approved-opening");

const INSTRUCTION = [
  "Remove only the small masked brown pot that is visible between the two trouser legs.",
  "Restore the paving, background and shadow that belong in that gap.",
  "Keep the pot behind the hand. Keep all five plants.",
  "Do not change the person, hands, clothing, dreadlocks, watering can, water, pose, or framing.",
  "Keep the image at 1530 by 2720 pixels.",
].join(" ");

export function approvedOpeningDir(): string {
  return ROOT;
}

export function potEditAllowed(input: {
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
    && input.label === POT_ACCEPT_LABEL;
}

export function buildPotMask(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const color = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return [rgba[offset] ?? 0, rgba[offset + 1] ?? 0, rgba[offset + 2] ?? 0] as const;
  };
  const warm = (r: number, g: number, b: number) => r > g + 6 && r > b + 4;
  const navy = (r: number, g: number, b: number) => !warm(r, g, b) && r < 55 && g < 80 && b < 120 && g < 90;
  const grass = (r: number, g: number, b: number) => g > r + 4 && g > 45;
  const paving = (r: number, g: number, b: number) => r > 80 && g > 68 && Math.abs(r - g) < 18 && Math.abs(g - b) < 28 && !warm(r, g, b);
  const selected = new Uint8Array(width * height);
  const yStart = 1754;
  const yEnd = Math.min(1870, height - 1);
  for (let y = yStart; y <= yEnd; y += 1) {
    const runs: Array<[number, number]> = [];
    let start = -1;
    for (let x = 430; x < 760 && x < width; x += 1) {
      const [r, g, b] = color(x, y);
      const on = navy(r, g, b);
      if (on && start < 0) start = x;
      if ((!on || x === Math.min(759, width - 1)) && start >= 0) {
        if (x - start > 6) runs.push([start, x - 1]);
        start = -1;
      }
    }
    let gap: [number, number] | null = null;
    for (let index = 0; index < runs.length - 1; index += 1) {
      const left = runs[index]?.[1] ?? 0;
      const right = runs[index + 1]?.[0] ?? 0;
      if (left < 620 && right > 490 && right - left < 130 && right - left > 3) gap = [left, right];
    }
    if (!gap) continue;
    let grassInGap = 0;
    for (let x = gap[0] + 1; x < gap[1]; x += 1) {
      const [r, g, b] = color(x, y);
      if (grass(r, g, b)) grassInGap += 1;
    }
    if (grassInGap > 4) continue;
    for (let x = gap[0] + 1; x < gap[1]; x += 1) {
      const [r, g, b] = color(x, y);
      if (!grass(r, g, b) && !paving(r, g, b)) selected[y * width + x] = 1;
    }
    let previous = -1;
    for (let x = gap[0]; x <= gap[1]; x += 1) {
      if (!selected[y * width + x]) continue;
      if (previous >= 0 && x - previous <= 14) {
        for (let fill = previous + 1; fill < x; fill += 1) {
          const [r, g, b] = color(fill, y);
          if (!grass(r, g, b) && !paving(r, g, b)) selected[y * width + fill] = 1;
        }
      }
      previous = x;
    }
  }
  for (let pass = 0; pass < 4; pass += 1) {
    const add: number[] = [];
    for (let y = yStart; y <= Math.min(1886, height - 1); y += 1) {
      for (let x = 500; x < 620 && x < width; x += 1) {
        if (selected[y * width + x]) continue;
        const [r, g, b] = color(x, y);
        if (!warm(r, g, b) || grass(r, g, b) || paving(r, g, b)) continue;
        const above = y > 0 && selected[(y - 1) * width + x] === 1;
        const beside = (x > 0 && selected[y * width + x - 1] === 1) || (x + 1 < width && selected[y * width + x + 1] === 1);
        if (above || beside) add.push(y * width + x);
      }
    }
    for (const index of add) selected[index] = 1;
  }
  for (let y = 1864; y <= Math.min(1880, height - 1); y += 1) {
    let previous = -1;
    for (let x = 500; x < 620 && x < width; x += 1) {
      if (!selected[y * width + x]) continue;
      if (previous >= 0 && x - previous <= 22) {
        for (let fill = previous + 1; fill < x; fill += 1) {
          const [r, g, b] = color(fill, y);
          if (g > r + 8 && g > 45) continue;
          selected[y * width + fill] = 1;
        }
      }
      previous = x;
    }
  }
  for (let pass = 0; pass < 3; pass += 1) {
    const add: number[] = [];
    for (let y = 1868; y <= Math.min(1882, height - 1); y += 1) {
      for (let x = 500; x < 600 && x < width; x += 1) {
        if (selected[y * width + x]) continue;
        const [r, g, b] = color(x, y);
        const darkRim = r < 78 && r + 2 >= g && r > b && g < 70 && !(g > r + 8 && g > 45);
        if (!darkRim) continue;
        const above = y > 0 && selected[(y - 1) * width + x] === 1;
        if (above) add.push(y * width + x);
      }
    }
    for (const index of add) selected[index] = 1;
  }
  for (let index = 0; index < selected.length; index += 1) {
    if (!selected[index]) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    const [r, g, b] = color(x, y);
    if (grass(r, g, b)) selected[index] = 0;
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

export async function writeApprovedOpeningPreview(): Promise<{ maskPixels: number }> {
  const source = await readFile(SOURCE);
  const decoded = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = new Uint8Array(decoded.data);
  const mask = buildPotMask(rgba, decoded.info.width, decoded.info.height);
  let maskPixels = 0;
  const preview = new Uint8Array(rgba);
  for (let index = 0; index < decoded.info.width * decoded.info.height; index += 1) {
    if (mask[index * 4] <= 127) continue;
    maskPixels += 1;
    const offset = index * 4;
    preview[offset] = 255;
    preview[offset + 1] = 0;
    preview[offset + 2] = 0;
  }
  await mkdir(ROOT, { recursive: true });
  await copyFile(SOURCE, path.join(ROOT, "original.png"));
  await sharp(Buffer.from(mask), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(ROOT, "mask.png"));
  await sharp(Buffer.from(preview), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(ROOT, "mask-full.png"));
  await sharp(Buffer.from(preview), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } })
    .extract({ left: 400, top: 1560, width: 560, height: 460 })
    .resize({ width: 1120, kernel: "nearest" })
    .png()
    .toFile(path.join(ROOT, "legs-crop.png"));
  return { maskPixels };
}

export async function confirmPotEdit(input: {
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
  if (!potEditAllowed({ ...input, label: input.confirmedLabel })) {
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
  const sourceFile = input.sourceFile ?? path.join(ROOT, "original.png");
  await mkdir(root, { recursive: true });
  const source = await readFile(sourceFile);
  const sourceHash = createHash("sha256").update(source).digest("hex");
  const record = {
    id: "phase-51f32-pot",
    ownerId: input.ownerId,
    projectId: input.projectId,
    sourceHash,
    model: "gemini-nano-banana-3",
    thinkingLevel: "minimal",
    providerRequests: 1,
    retries: 0,
    variableCostAccepted: true,
    hardGuarantee: false,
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
  const mask = buildPotMask(rgba, decoded.info.width, decoded.info.height);
  await sharp(Buffer.from(mask), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(path.join(root, "mask.png"));
  const payload = {
    model: "gemini-nano-banana-3",
    input: [
      { type: "image", mime_type: "image/png", data: source.toString("base64"), annotations: [{ type: "image_metadata", reference_type: "base_image" }] },
      { type: "image", mime_type: "image/png", data: (await readFile(path.join(root, "mask.png"))).toString("base64"), annotations: [{ type: "image_metadata", reference_type: "mask" }] },
      { type: "text", text: INSTRUCTION },
    ],
    response_modalities: ["image"],
    response_format: { type: "image", mime_type: "image/png" },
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
      const protectedPath = path.join(root, "protected.png");
      await sharp(Buffer.from(restored.image), { raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 } }).png().toFile(protectedPath);
      if (decoded.info.width >= 960 && decoded.info.height >= 2020) {
        await sharp(protectedPath).extract({ left: 400, top: 1560, width: 560, height: 460 }).resize({ width: 1120, kernel: "nearest" }).png().toFile(path.join(root, "protected-legs.png"));
      }
      await writeFile(path.join(root, "continuity.json"), JSON.stringify({
        episode: "onder-de-lampen",
        role: "opening-reference",
        file: "protected.png",
        original: "original.png",
        width: decoded.info.width,
        height: decoded.info.height,
        outsideChanged: 0,
        approved: [
          "Rasta: identiteit, haar en kleding",
          "CHEFF: identiteit en kleding",
          "Geen extra logo's of haaraccessoires",
          "Vijf planten op het huidige formaat",
          "De gieter",
          "De tuin, belichting en materialen",
          "Fotografische omgeving",
          "Alleen de personages zijn gestileerde 3D-animatie",
        ],
      }, null, 2));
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

export function localPotGate(request: Request, email: string) {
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
    label: POT_ACCEPT_LABEL,
  };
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
