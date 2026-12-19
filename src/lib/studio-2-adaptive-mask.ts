/**
 * Grows a seed mask through connected object colors.
 * The reach scales with the seed. Skin is not entered.
 * A difference map is not used to allow extra pixels.
 */

export type Box = { left: number; top: number; right: number; bottom: number };

export type AdaptiveMask = {
  object: Uint8Array;
  allowed: Uint8Array;
  box: Box;
  reach: number;
  margin: number;
};

function skin(r: number, g: number, b: number): boolean {
  return r > 150 && g > 110 && b > 80 && r > g && g > b - 10 && r - g < 100 && r - b < 140;
}

function objectColor(r: number, g: number, b: number): boolean {
  const green = g > 55 && g > r + 12 && g + 10 >= b;
  const yellow = r > 150 && g > 120 && b < 130 && r - b > 40;
  const red = r > 120 && r > g + 25 && r > b + 15 && g < 180;
  return green || yellow || red;
}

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
  if (right < 0) return null;
  return { left, top, right, bottom };
}

export function expandConnectedObject(rgba: Uint8Array, seed: Uint8Array, width: number, height: number): AdaptiveMask | null {
  const seedBox = boxOf(seed, width, height);
  if (!seedBox) return null;
  const span = Math.max(seedBox.right - seedBox.left, seedBox.bottom - seedBox.top, 1);
  const reach = Math.max(6, Math.round(Math.min(span, 160) * 0.5));
  const margin = Math.max(2, Math.min(6, Math.round(span * 0.08)));
  const left = Math.max(0, seedBox.left - reach - margin);
  const top = Math.max(0, seedBox.top - reach - margin);
  const right = Math.min(width - 1, seedBox.right + reach + margin);
  const bottom = Math.min(height - 1, seedBox.bottom + reach + margin);
  const object = new Uint8Array(width * height * 4);
  const queue: number[] = [];
  const seen = new Uint8Array(width * height);
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const index = y * width + x;
      if (seed[index * 4] <= 127) continue;
      seen[index] = 1;
      object[index * 4] = 255;
      object[index * 4 + 1] = 255;
      object[index * 4 + 2] = 255;
      object[index * 4 + 3] = 255;
      queue.push(index);
    }
  }
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const index = queue[cursor];
    const x = index % width;
    const y = Math.floor(index / width);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < left || ny < top || nx > right || ny > bottom) continue;
        const next = ny * width + nx;
        if (seen[next]) continue;
        const outside = nx < seedBox.left - reach || ny < seedBox.top - reach || nx > seedBox.right + reach || ny > seedBox.bottom + reach;
        if (outside) continue;
        const offset = next * 4;
        const r = rgba[offset];
        const g = rgba[offset + 1];
        const b = rgba[offset + 2];
        if (skin(r, g, b) || !objectColor(r, g, b)) continue;
        seen[next] = 1;
        object[offset] = 255;
        object[offset + 1] = 255;
        object[offset + 2] = 255;
        object[offset + 3] = 255;
        queue.push(next);
      }
    }
  }
  const allowed = new Uint8Array(object);
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const index = y * width + x;
      if (object[index * 4] > 127) continue;
      let near = false;
      for (let dy = -margin; dy <= margin && !near; dy += 1) {
        for (let dx = -margin; dx <= margin; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (object[(ny * width + nx) * 4] > 127) near = true;
        }
      }
      if (!near) continue;
      const offset = index * 4;
      if (skin(rgba[offset], rgba[offset + 1], rgba[offset + 2])) continue;
      allowed[offset] = 255;
      allowed[offset + 1] = 255;
      allowed[offset + 2] = 255;
      allowed[offset + 3] = 255;
    }
  }
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    if (!skin(rgba[offset], rgba[offset + 1], rgba[offset + 2])) continue;
    object[offset] = 0;
    object[offset + 3] = 0;
    allowed[offset] = 0;
    allowed[offset + 3] = 0;
  }
  const box = boxOf(allowed, width, height) ?? seedBox;
  return { object, allowed, box, reach, margin };
}

export function compositeAllowed(
  original: Uint8Array,
  edited: Uint8Array,
  allowed: Uint8Array,
  object: Uint8Array,
  width: number,
  height: number,
  feather: boolean,
): Uint8Array {
  const image = new Uint8Array(original);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    if (allowed[offset] <= 127) continue;
    if (!feather || object[offset] > 127) {
      image[offset] = edited[offset];
      image[offset + 1] = edited[offset + 1];
      image[offset + 2] = edited[offset + 2];
      continue;
    }
    image[offset] = Math.round(original[offset] * 0.35 + edited[offset] * 0.65);
    image[offset + 1] = Math.round(original[offset + 1] * 0.35 + edited[offset + 1] * 0.65);
    image[offset + 2] = Math.round(original[offset + 2] * 0.35 + edited[offset + 2] * 0.65);
  }
  return image;
}

export type RepairStatus = "PASS" | "FAIL" | "UNCERTAIN" | "NOT_CHECKED";

export function judgeLocalRepair(input: {
  outsideChanged: number;
  residuePixels: number;
  faceMaxDelta: number;
}): RepairStatus {
  if (input.outsideChanged > 0 || input.faceMaxDelta > 12) return "FAIL";
  if (input.residuePixels > 40) return "FAIL";
  if (input.residuePixels > 0) return "UNCERTAIN";
  return "PASS";
}
