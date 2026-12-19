/**
 * Local mask for a small tricolor accessory.
 * The search uses color, not a stored coordinate of one character.
 * A saved mask is only valid for the source hash that produced it.
 */

export type SelectedMask = {
  mask: Uint8Array;
  box: { left: number; top: number; right: number; bottom: number };
  method: "local-tricolor-cluster";
  manual: false;
};

function isYellow(r: number, g: number, b: number): boolean {
  return r > 170 && g > 140 && b < 100 && r - b > 80;
}

function isRed(r: number, g: number, b: number): boolean {
  return r > 150 && r > g + 40 && r > b + 30 && g < 140;
}

function isGreen(r: number, g: number, b: number): boolean {
  return g > 90 && g > r + 15 && g > b + 15 && r < 160;
}

export function selectTricolorAccessoryMask(rgba: Uint8Array, width: number, height: number): SelectedMask | null {
  const hits: number[] = [];
  const radius = 16;
  for (let y = radius; y < height - radius; y += 1) {
    for (let x = radius; x < width - radius; x += 1) {
      const offset = (y * width + x) * 4;
      if (!isYellow(rgba[offset], rgba[offset + 1], rgba[offset + 2])) continue;
      let green = false;
      let red = false;
      for (let dy = 4; dy <= radius && (!green || !red); dy += 1) {
        const up = ((y - dy) * width + x) * 4;
        const down = ((y + dy) * width + x) * 4;
        if (!green && isGreen(rgba[up], rgba[up + 1], rgba[up + 2])) green = true;
        if (!red && isRed(rgba[down], rgba[down + 1], rgba[down + 2])) red = true;
      }
      if (green && red) hits.push(y * width + x);
    }
  }
  if (hits.length < 20) return null;
  const clusters: number[][] = [];
  const used = new Set<number>();
  for (const index of hits) {
    if (used.has(index)) continue;
    const cluster = [index];
    used.add(index);
    for (let cursor = 0; cursor < cluster.length; cursor += 1) {
      const current = cluster[cursor];
      const cx = current % width;
      const cy = Math.floor(current / width);
      for (const other of hits) {
        if (used.has(other)) continue;
        const ox = other % width;
        const oy = Math.floor(other / width);
        if (Math.abs(ox - cx) <= 6 && Math.abs(oy - cy) <= 6) {
          used.add(other);
          cluster.push(other);
        }
      }
    }
    clusters.push(cluster);
  }
  const compact = clusters.filter((cluster) => {
    const xs = cluster.map((index) => index % width);
    const ys = cluster.map((index) => Math.floor(index / width));
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return cluster.length >= 20 && span <= 40 && Math.min(...ys) < height * 0.7;
  }).sort((left, right) => right.length - left.length);
  if (compact.length === 0) return null;
  if (compact.length > 1 && compact[0].length < compact[1].length * 3) return null;
  const chosen = compact[0];
  const xs = chosen.map((index) => index % width);
  const ys = chosen.map((index) => Math.floor(index / width));
  const left = Math.max(0, Math.min(...xs) - 18);
  const top = Math.max(0, Math.min(...ys) - 22);
  const right = Math.min(width - 1, Math.max(...xs) + 18);
  const bottom = Math.min(height - 1, Math.max(...ys) + 22);
  const mask = new Uint8Array(width * height * 4);
  const reach = 14;
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      let near = false;
      for (const index of chosen) {
        const hx = index % width;
        const hy = Math.floor(index / width);
        if ((x - hx) * (x - hx) + (y - hy) * (y - hy) <= reach * reach) {
          near = true;
          break;
        }
      }
      if (!near) continue;
      const offset = (y * width + x) * 4;
      mask[offset] = 255;
      mask[offset + 1] = 255;
      mask[offset + 2] = 255;
      mask[offset + 3] = 255;
    }
  }
  return { mask, box: { left, top, right, bottom }, method: "local-tricolor-cluster", manual: false };
}
