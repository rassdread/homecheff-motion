/**
 * Draws the corrected plant zone on the repaired plate.
 * It does not call a provider and does not replace the source plate.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { zoneForBed, type Box } from "@/lib/studio-2-body-zone";

function boxOf(mask: Uint8Array, width: number, height: number): Box | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (mask[(y * width + x) * 4] <= 127) continue;
      if (x < left) left = x;
      if (y < top) top = y;
      if (x > right) right = x;
      if (y > bottom) bottom = y;
    }
  }
  return right < 0 ? null : { left, top, right, bottom };
}

function skin(r: number, g: number, b: number): boolean {
  return r > 140 && g > 50 && b > 25 && r > g + 18 && r > b + 20 && r - g < 130 && g + 15 > b;
}

function metal(r: number, g: number, b: number): boolean {
  return Math.max(r, g, b) - Math.min(r, g, b) < 28 && (r + g + b) / 3 > 90 && (r + g + b) / 3 < 210;
}

export async function writePlantZonePreview(): Promise<Record<string, number>> {
  const platePath = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f22-hair", "improved-feather.png");
  const maskPath = path.join(process.cwd(), ".local-media", "orders", "comparisons", "plants-mask.png");
  const decoded = await sharp(await readFile(platePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await sharp(await readFile(maskPath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = decoded.info.width;
  const height = decoded.info.height;
  const rgba = new Uint8Array(decoded.data);
  const bed = boxOf(new Uint8Array(mask.data), width, height);
  if (!bed) throw new Error("BED_MISSING");
  const zone = zoneForBed(rgba, width, height, bed);
  if (!zone) throw new Error("FIGURE_MISSING");
  const image = new Uint8Array(rgba);
  const paint = (x: number, y: number, color: [number, number, number], amount: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const offset = (y * width + x) * 4;
    if (skin(rgba[offset], rgba[offset + 1], rgba[offset + 2])) return;
    image[offset] = Math.round(rgba[offset] * (1 - amount) + color[0] * amount);
    image[offset + 1] = Math.round(rgba[offset + 1] * (1 - amount) + color[1] * amount);
    image[offset + 2] = Math.round(rgba[offset + 2] * (1 - amount) + color[2] * amount);
  };
  for (let y = bed.top; y <= bed.bottom; y += 1) {
    for (let x = bed.left; x <= bed.right; x += 1) {
      if (mask.data[(y * width + x) * 4] > 127) paint(x, y, [230, 170, 40], 0.28);
    }
  }
  for (let y = zone.futureTop; y < bed.top; y += 1) {
    for (let x = bed.left; x <= bed.right; x += 1) {
      const offset = (y * width + x) * 4;
      if (metal(rgba[offset], rgba[offset + 1], rgba[offset + 2])) paint(x, y, [255, 255, 255], 0.35);
      else paint(x, y, [40, 130, 230], 0.28);
    }
  }
  const shadowTop = Math.min(height - 1, bed.bottom);
  const shadowBottom = Math.min(height - 1, bed.bottom + Math.round((zone.feet - zone.figure.top) * 0.05));
  for (let y = shadowTop; y <= shadowBottom; y += 1) {
    for (let x = bed.left; x <= bed.right; x += 1) paint(x, y, [40, 50, 20], 0.25);
  }
  const bases = bed.top + Math.round((bed.bottom - bed.top) * 0.35);
  for (let plant = 0; plant < 5; plant += 1) {
    const center = bed.left + Math.round(((plant + 0.5) / 5) * (bed.right - bed.left));
    const half = Math.round((bed.right - bed.left) / 16);
    for (let y = zone.futureTop; y <= bases; y += 1) {
      const grow = (y - zone.futureTop) / Math.max(1, bases - zone.futureTop);
      const reach = Math.max(2, Math.round(half * grow));
      for (let x = center - reach; x <= center + reach; x += 1) paint(x, y, [30, 110, 40], 0.55);
    }
  }
  const out = path.join(process.cwd(), ".local-media", "orders", "comparisons", "plants-height-preview.png");
  const zoneOut = path.join(process.cwd(), ".local-media", "orders", "comparisons", "plants-future-zone.png");
  await sharp(Buffer.from(image), { raw: { width, height, channels: 4 } }).png().toFile(out);
  await sharp(Buffer.from(image), { raw: { width, height, channels: 4 } }).png().toFile(zoneOut);
  return {
    futureTop: zone.futureTop,
    shoulders: zone.shoulders,
    chest: zone.chest,
    waist: zone.waist,
    knees: zone.knees,
    feet: zone.feet,
    head: zone.figure.top,
  };
}
