/**
 * Local hanging-product count.
 * Powdered hanging balls are counted from bright round blobs, without a paid model.
 */

import sharp from "sharp";

export async function countHangingSugarBalls(bytes: Buffer): Promise<{ count: number; confident: boolean }> {
  const width = 180;
  const height = 320;
  const { data } = await sharp(bytes).resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = new Uint8Array(width * height);
  for (let y = 8; y < Math.round(height * 0.72); y += 1) {
    for (let x = Math.round(width * 0.28); x < width - 4; x += 1) {
      const index = (y * width + x) * 3;
      const r = data[index] ?? 0;
      const g = data[index + 1] ?? 0;
      const b = data[index + 2] ?? 0;
      const bright = r > 168 && g > 150 && b > 120 && Math.abs(r - g) < 55;
      if (bright) mask[y * width + x] = 1;
    }
  }
  const seen = new Uint8Array(width * height);
  let count = 0;
  const sizes: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const start = y * width + x;
      if (!mask[start] || seen[start]) continue;
      let size = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const current = stack.pop()!;
        size += 1;
        const cx = current % width;
        const cy = Math.floor(current / width);
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (!mask[next] || seen[next]) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      const round = boxW > 6 && boxH > 6 && boxW < 42 && boxH < 42 && Math.abs(boxW - boxH) < 16;
      if (round && size > 28 && size < 900) {
        count += 1;
        sizes.push(size);
      }
    }
  }
  return { count, confident: count >= 3 && count <= 12 };
}

export async function foliageScore(bytes: Buffer): Promise<number> {
  const { data } = await sharp(bytes).resize(80, 140, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let green = 0;
  let total = 0;
  for (let index = 0; index < data.length; index += 3) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    total += 1;
    if (g > 40 && g > r && g > b) green += 1;
  }
  return total ? green / total : 0;
}
