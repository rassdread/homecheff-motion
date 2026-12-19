/**
 * Local repair of the saved Gemini hair result.
 * It never replaces original.png, raw.png, protected.png, or mask.png.
 */

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { compositeAllowed, expandConnectedObject, judgeLocalRepair } from "@/lib/studio-2-adaptive-mask";
import { compareRgba } from "@/lib/studio-2-pixel-protect";

const ROOT = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f22-hair");

function greenResidue(original: Uint8Array, result: Uint8Array, box: { left: number; top: number; right: number; bottom: number }, width: number): number {
  let count = 0;
  for (let y = box.top; y <= box.bottom; y += 1) {
    for (let x = box.left; x <= box.right; x += 1) {
      const offset = (y * width + x) * 4;
      const wasGreen = original[offset + 1] > original[offset] + 25 && original[offset + 1] > 80;
      const stillGreen = result[offset + 1] > result[offset] + 25 && result[offset + 1] > 80;
      if (wasGreen && stillGreen) count += 1;
    }
  }
  return count;
}

function skinDelta(original: Uint8Array, result: Uint8Array): number {
  let max = 0;
  for (let offset = 0; offset < original.length; offset += 4) {
    const r = original[offset];
    const g = original[offset + 1];
    const b = original[offset + 2];
    if (!(r > 150 && g > 110 && b > 80 && r > g && g > b - 10 && r - g < 100 && r - b < 140)) continue;
    const delta = Math.max(
      Math.abs(r - result[offset]),
      Math.abs(g - result[offset + 1]),
      Math.abs(b - result[offset + 2]),
    );
    if (delta > max) max = delta;
  }
  return max;
}

export async function writeLocalHairRepair(): Promise<Record<string, unknown>> {
  const sourceBefore = createHash("sha256").update(await readFile(path.join(ROOT, "original.png"))).digest("hex");
  const rawBefore = createHash("sha256").update(await readFile(path.join(ROOT, "raw.png"))).digest("hex");
  const maskBefore = createHash("sha256").update(await readFile(path.join(ROOT, "mask.png"))).digest("hex");
  const originalBytes = await readFile(path.join(ROOT, "original.png"));
  const rawBytes = await readFile(path.join(ROOT, "raw.png"));
  const maskBytes = await readFile(path.join(ROOT, "mask.png"));
  const decoded = await sharp(originalBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const raw = await sharp(rawBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await sharp(maskBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = decoded.info.width;
  const height = decoded.info.height;
  const expanded = expandConnectedObject(new Uint8Array(decoded.data), new Uint8Array(mask.data), width, height);
  if (!expanded) throw new Error("MASK_EXPAND_FAILED");
  const hard = compositeAllowed(new Uint8Array(decoded.data), new Uint8Array(raw.data), expanded.object, expanded.object, width, height, false);
  const feather = compositeAllowed(new Uint8Array(decoded.data), new Uint8Array(raw.data), expanded.allowed, expanded.object, width, height, true);
  const hardReport = compareRgba(new Uint8Array(decoded.data), hard, expanded.allowed, width, height);
  const featherReport = compareRgba(new Uint8Array(decoded.data), feather, expanded.allowed, width, height);
  const originalMaskReport = compareRgba(new Uint8Array(decoded.data), hard, new Uint8Array(mask.data), width, height);
  const residue = greenResidue(new Uint8Array(decoded.data), feather, expanded.box, width);
  const status = judgeLocalRepair({
    outsideChanged: featherReport.outsideChanged,
    residuePixels: residue,
    faceMaxDelta: skinDelta(new Uint8Array(decoded.data), feather),
  });
  await sharp(Buffer.from(expanded.allowed), { raw: { width, height, channels: 4 } }).png().toFile(path.join(ROOT, "improved-mask.png"));
  await sharp(Buffer.from(hard), { raw: { width, height, channels: 4 } }).png().toFile(path.join(ROOT, "improved-protected.png"));
  await sharp(Buffer.from(feather), { raw: { width, height, channels: 4 } }).png().toFile(path.join(ROOT, "improved-feather.png"));
  const crop = {
    left: expanded.box.left,
    top: expanded.box.top,
    width: expanded.box.right - expanded.box.left + 1,
    height: expanded.box.bottom - expanded.box.top + 1,
  };
  await sharp(path.join(ROOT, "improved-protected.png")).extract(crop).resize({ width: 480, kernel: "nearest" }).png().toFile(path.join(ROOT, "crop-improved.png"));
  await sharp(path.join(ROOT, "improved-feather.png")).extract(crop).resize({ width: 480, kernel: "nearest" }).png().toFile(path.join(ROOT, "crop-feather.png"));
  const pad = Math.max(crop.width, crop.height) * 2;
  const context = {
    left: Math.max(0, expanded.box.left - pad),
    top: Math.max(0, expanded.box.top - pad),
    width: Math.min(width - Math.max(0, expanded.box.left - pad), crop.width + pad * 2),
    height: Math.min(height - Math.max(0, expanded.box.top - pad), crop.height + pad * 2),
  };
  await sharp(path.join(ROOT, "improved-feather.png")).extract(context).png().toFile(path.join(ROOT, "crop-hair-context.png"));
  const report = {
    status,
    residue,
    skinMaxDelta: skinDelta(new Uint8Array(decoded.data), feather),
    reach: expanded.reach,
    margin: expanded.margin,
    hardOutsideFinal: hardReport.outsideChanged,
    featherOutsideFinal: featherReport.outsideChanged,
    changedInsideOriginalMask: originalMaskReport.insideChanged,
    changedInsideFinalMask: featherReport.insideChanged,
    changedInsideRepairMargin: Math.max(0, featherReport.insideChanged - originalMaskReport.insideChanged),
    sourceUnchanged: createHash("sha256").update(await readFile(path.join(ROOT, "original.png"))).digest("hex") === sourceBefore
      && createHash("sha256").update(await readFile(path.join(ROOT, "raw.png"))).digest("hex") === rawBefore
      && createHash("sha256").update(await readFile(path.join(ROOT, "mask.png"))).digest("hex") === maskBefore,
  };
  await writeFile(path.join(ROOT, "improved-report.json"), JSON.stringify(report, null, 2));
  return report;
}
