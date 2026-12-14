/**
 * Face box for a stylized character when MediaPipe returns no landmarks.
 * Uses the same left/right split as the existing dialogue face crop.
 * Skin colour finds the face. The open mouth is not skin, so the box
 * continues below the last skin pixels to keep the jaw inside.
 */

export type FaceBox = [number, number, number, number];

export type FaceSearch = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

/** CHEFF stands on the right of the shared shot. Rasta stands on the left. A solo crop searches the face, not the raised glove. */
export function speakerSearch(width: number, height: number, speaker: "cheff" | "rasta" | "solo"): FaceSearch {
  if (speaker === "cheff") {
    return {
      minX: Math.round(width * 0.5),
      maxX: width - 1,
      minY: Math.round(height * 0.0),
      maxY: Math.round(height * 0.46),
    };
  }
  if (speaker === "rasta") {
    return {
      minX: Math.round(width * 0.02),
      maxX: Math.round(width * 0.48),
      minY: Math.round(height * 0.0),
      maxY: Math.round(height * 0.42),
    };
  }
  return {
    minX: Math.round(width * 0.22),
    maxX: Math.round(width * 0.9),
    minY: Math.round(height * 0.1),
    maxY: Math.round(height * 0.78),
  };
}

function isSkin(r: number, g: number, b: number): boolean {
  const white = r > 236 && g > 224 && b > 200;
  const green = g > r + 8 && g > b;
  const blue = b > r + 12 && b > g;
  return (
    r >= 175 &&
    r <= 248 &&
    g >= 125 &&
    g <= 225 &&
    b >= 85 &&
    b <= 205 &&
    r + 8 >= g &&
    g + 16 >= b &&
    r - b >= 16 &&
    !white &&
    !green &&
    !blue
  );
}

function percentile(sorted: number[], ratio: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)));
  return sorted[index] ?? 0;
}

export function faceBoxFromRgba(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
  search?: FaceSearch,
): FaceBox | null {
  const window = search ?? { minX: 0, maxX: width - 1, minY: 0, maxY: height - 1 };
  const minX = Math.max(0, window.minX);
  const maxX = Math.min(width - 1, window.maxX);
  const minY = Math.max(0, window.minY);
  const maxY = Math.min(height - 1, window.maxY);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const index = (y * width + x) * channels;
      if (!isSkin(data[index] ?? 0, data[index + 1] ?? 0, data[index + 2] ?? 0)) continue;
      xs.push(x);
      ys.push(y);
    }
  }
  if (xs.length < 400) return null;
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  let x1 = percentile(xs, 0.06);
  let x2 = percentile(xs, 0.94);
  let y1 = percentile(ys, 0.03);
  const ySkin = percentile(ys, 0.97);
  const boxWidth = x2 - x1;
  const boxHeight = ySkin - y1;
  if (boxWidth < 24 || boxHeight < 24) return null;
  x1 -= Math.round(boxWidth * 0.08);
  x2 += Math.round(boxWidth * 0.06);
  y1 -= Math.round(boxHeight * 0.06);
  let y2 = ySkin + Math.round(boxHeight * 0.3);
  x1 = Math.max(0, Math.min(width - 2, x1));
  y1 = Math.max(0, Math.min(height - 2, y1));
  x2 = Math.max(x1 + 1, Math.min(width - 1, x2));
  y2 = Math.max(y1 + 1, Math.min(height - 1, y2));
  if (x2 - x1 < 24 || y2 - y1 < 24) return null;
  return [x1, y1, x2, y2];
}

export function faceTrackInside(boxes: FaceBox[], width: number, height: number): boolean {
  return boxes.every(([x1, y1, x2, y2]) => x1 >= 0 && y1 >= 0 && x2 < width && y2 < height && x2 > x1 && y2 > y1);
}

/** Moves a proposed track so its first box is centred on the point the customer chose. */
export function shiftFaceTrack(
  boxes: FaceBox[],
  point: [number, number],
  width: number,
  height: number,
): FaceBox[] | null {
  const first = boxes[0];
  if (!first || !faceTrackInside(boxes, width, height)) return null;
  const dx = point[0] - Math.round((first[0] + first[2]) / 2);
  const dy = point[1] - Math.round((first[1] + first[3]) / 2);
  const shifted = boxes.map(([x1, y1, x2, y2]) => [x1 + dx, y1 + dy, x2 + dx, y2 + dy] as FaceBox);
  return faceTrackInside(shifted, width, height) ? shifted : null;
}
