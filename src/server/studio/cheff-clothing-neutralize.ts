/**
 * Local CHEFF clothing neutralization for production copies.
 * Original portraits stay unchanged. No image generator is called.
 */

import sharp from "sharp";

type Rgb = { r: number; g: number; b: number };

function lum(p: Rgb): number {
  return (p.r + p.g + p.b) / 3;
}

function isApronGreen(p: Rgb): boolean {
  return p.g > p.r + 10 && p.g > p.b + 6 && p.g >= 28 && p.r <= 95 && p.b <= 90;
}

function isHatWhite(p: Rgb): boolean {
  return lum(p) > 168 && Math.abs(p.r - p.g) < 28 && Math.abs(p.g - p.b) < 32;
}

export async function neutralizeCheffClothingLocally(input: Buffer): Promise<Buffer> {
  const image = sharp(input).ensureAlpha();
  const meta = await image.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const pixels = Buffer.from(await image.raw().toBuffer());
  const at = (x: number, y: number): Rgb => {
    const i = (y * width + x) * 4;
    return { r: pixels[i]!, g: pixels[i + 1]!, b: pixels[i + 2]! };
  };
  const set = (x: number, y: number, p: Rgb) => {
    const i = (y * width + x) * 4;
    pixels[i] = p.r;
    pixels[i + 1] = p.g;
    pixels[i + 2] = p.b;
  };

  const apron = new Uint8Array(width * height);
  const apronTop = Math.round(height * 0.32);
  const apronBottom = Math.round(height * 0.90);
  for (let y = apronTop; y < apronBottom; y += 1) {
    for (let x = Math.round(width * 0.18); x < Math.round(width * 0.82); x += 1) {
      if (isApronGreen(at(x, y))) apron[y * width + x] = 1;
    }
  }
  const mark = new Uint8Array(width * height);
  for (let y = apronTop; y < apronBottom; y += 1) {
    for (let x = Math.round(width * 0.22); x < Math.round(width * 0.78); x += 1) {
      if (apron[y * width + x]) continue;
      if (lum(at(x, y)) < 70) continue;
      let nearby = 0;
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -6; dx <= 6; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          nearby += apron[ny * width + nx]!;
        }
      }
      if (nearby >= 8) mark[y * width + x] = 1;
    }
  }

  const dilated = new Uint8Array(mark);
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      if (!mark[y * width + x]) continue;
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) dilated[(y + dy) * width + (x + dx)] = 1;
      }
    }
  }

  const pending = new Uint8Array(dilated);
  for (let pass = 0; pass < 80; pass += 1) {
    let filled = 0;
    for (let y = apronTop; y < apronBottom; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!pending[y * width + x]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            if (pending[ny * width + nx]) continue;
            const p = at(nx, ny);
            if (!isApronGreen(p) && !apron[ny * width + nx]) continue;
            r += p.r;
            g += p.g;
            b += p.b;
            n += 1;
          }
        }
        if (n >= 3) {
          set(x, y, { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) });
          pending[y * width + x] = 0;
          apron[y * width + x] = 1;
          filled += 1;
        }
      }
    }
    if (!filled) break;
  }

  const hatBottom = Math.round(height * 0.30);
  const hatMark = new Uint8Array(width * height);
  let hatHits = 0;
  for (let y = Math.round(height * 0.04); y < hatBottom; y += 1) {
    for (let x = Math.round(width * 0.30); x < Math.round(width * 0.70); x += 1) {
      const p = at(x, y);
      const greenText = p.g > p.r + 12 && p.g > p.b + 6 && p.g > 40 && lum(p) < 190;
      if (!greenText) continue;
      let whiteNear = 0;
      for (let dy = -5; dy <= 5; dy += 1) {
        for (let dx = -5; dx <= 5; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (isHatWhite(at(nx, ny))) whiteNear += 1;
        }
      }
      if (whiteNear >= 3) {
        hatMark[y * width + x] = 1;
        hatHits += 1;
      }
    }
  }

  const icon = new Uint8Array(width * height);
  for (let y = apronTop; y < apronBottom; y += 1) {
    for (let x = Math.round(width * 0.28); x < Math.round(width * 0.72); x += 1) {
      const p = at(x, y);
      if (lum(p) < 150 || Math.abs(p.r - p.g) > 40) continue;
      let greenNear = 0;
      for (let dy = -8; dy <= 8; dy += 1) {
        for (let dx = -8; dx <= 8; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (isApronGreen(at(nx, ny))) greenNear += 1;
        }
      }
      if (greenNear >= 4) icon[y * width + x] = 1;
    }
  }
  const seen = new Uint8Array(width * height);
  for (let y = apronTop; y < apronBottom; y += 1) {
    for (let x = Math.round(width * 0.28); x < Math.round(width * 0.72); x += 1) {
      if (!icon[y * width + x] || seen[y * width + x]) continue;
      const stack: Array<[number, number]> = [[x, y]];
      seen[y * width + x] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;
      while (stack.length) {
        const current = stack.pop();
        if (!current) break;
        const [cx, cy] = current;
        count += 1;
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (!icon[ny * width + nx] || seen[ny * width + nx]) continue;
          seen[ny * width + nx] = 1;
          stack.push([nx, ny]);
        }
      }
      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      if (count < 40 || boxW > width * 0.16 || boxH > height * 0.12) continue;
      const pad = 6;
      const left = Math.max(1, minX - pad);
      const top = Math.max(apronTop, minY - pad);
      const right = Math.min(width - 2, maxX + pad);
      const bottom = Math.min(apronBottom - 1, maxY + pad);
      for (let fy = top; fy <= bottom; fy += 1) {
        for (let fx = left; fx <= right; fx += 1) {
          let r = 0;
          let g = 0;
          let b = 0;
          let n = 0;
          for (let radius = 1; radius <= 48 && n < 8; radius += 1) {
            for (let dy = -radius; dy <= radius; dy += 1) {
              for (let dx = -radius; dx <= radius; dx += 1) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
                const nx = fx + dx;
                const ny = fy + dy;
                if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                if (nx >= left && nx <= right && ny >= top && ny <= bottom) continue;
                const p = at(nx, ny);
                if (!isApronGreen(p)) continue;
                r += p.r;
                g += p.g;
                b += p.b;
                n += 1;
              }
            }
          }
          if (n) set(fx, fy, { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) });
        }
      }
    }
  }

  if (hatHits > 12) {
    const hatPending = new Uint8Array(hatMark);
    for (let y = 2; y < hatBottom; y += 1) {
      for (let x = 2; x < width - 2; x += 1) {
        if (!hatMark[y * width + x]) continue;
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) hatPending[(y + dy) * width + (x + dx)] = 1;
        }
      }
    }
    for (let pass = 0; pass < 40; pass += 1) {
      let filled = 0;
      for (let y = 1; y < hatBottom; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
          if (!hatPending[y * width + x]) continue;
          let r = 0;
          let g = 0;
          let b = 0;
          let n = 0;
          for (let dy = -2; dy <= 2; dy += 1) {
            for (let dx = -2; dx <= 2; dx += 1) {
              const nx = x + dx;
              const ny = y + dy;
              if (hatPending[ny * width + nx]) continue;
              const p = at(nx, ny);
              if (!isHatWhite(p)) continue;
              r += p.r;
              g += p.g;
              b += p.b;
              n += 1;
            }
          }
          if (n >= 3) {
            set(x, y, { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) });
            hatPending[y * width + x] = 0;
            filled += 1;
          }
        }
      }
      if (!filled) break;
    }
    for (let y = 1; y < hatBottom; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!hatPending[y * width + x]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let dy = -3; dy <= 3; dy += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            const p = at(x + dx, y + dy);
            if (!isHatWhite(p)) continue;
            r += p.r;
            g += p.g;
            b += p.b;
            n += 1;
          }
        }
        if (n) {
          set(x, y, { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) });
          hatPending[y * width + x] = 0;
        }
      }
    }
  }

  return sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
}
