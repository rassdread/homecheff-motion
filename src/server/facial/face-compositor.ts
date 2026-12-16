/**
 * Local lower-face compositor.
 * It shifts existing pixels. It does not paste an ellipse and it does not invent a new face.
 */

import type { AnchorPoint, FacialRig } from "@/server/facial/facial-rig";
import { faceSimilarity, followFaceBox, type FaceBox } from "@/server/facial/facial-rig";

export type CloseMouthResult = {
  frame: Uint8ClampedArray;
  chinShiftPx: number;
  changedPixels: number;
  preservedPixels: number;
};

function need(anchors: FacialRig["anchors"], id: "upperLip" | "lowerLip" | "mouthLeft" | "mouthRight" | "chin"): AnchorPoint | null {
  return anchors[id] ?? null;
}

/** Collapse the open mouth by sampling the lower lip and chin upward. Pixels above the upper lip stay. */
export function closeRestingMouth(input: {
  frame: Uint8ClampedArray;
  width: number;
  height: number;
  anchors: FacialRig["anchors"];
  /** 1 closes by the measured opening. 0 leaves the frame unchanged. */
  amount?: number;
}): CloseMouthResult {
  const { frame, width, height } = input;
  const amount = Math.max(0, Math.min(1, input.amount ?? 1));
  const upper = need(input.anchors, "upperLip");
  const lower = need(input.anchors, "lowerLip");
  const left = need(input.anchors, "mouthLeft");
  const right = need(input.anchors, "mouthRight");
  const chin = need(input.anchors, "chin");
  const output = new Uint8ClampedArray(frame);
  if (!upper || !lower || !left || !right || !chin || amount === 0) {
    return { frame: output, chinShiftPx: 0, changedPixels: 0, preservedPixels: width * height };
  }

  const opening = Math.max(0, lower.y - upper.y - 3);
  const gap = opening * amount;
  if (gap < 1) {
    return { frame: output, chinShiftPx: 0, changedPixels: 0, preservedPixels: width * height };
  }

  const centerX = (left.x + right.x) / 2;
  const mouthHalf = Math.max(6, Math.abs(right.x - left.x) / 2);
  const cheekLeft = input.anchors.cheekLeft?.x ?? left.x - 10;
  const cheekRight = input.anchors.cheekRight?.x ?? right.x + 10;
  const cheekHalf = Math.max(mouthHalf + 4, Math.abs(cheekLeft - centerX), Math.abs(cheekRight - centerX));
  const top = Math.max(0, Math.round(upper.y));
  const bottom = Math.min(height - 1, Math.round(chin.y + 8));
  let changedPixels = 0;
  let preservedPixels = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      if (y < top || y > bottom) {
        preservedPixels += 1;
        continue;
      }
      const nx = Math.abs(x - centerX);
      let weight = 0;
      if (nx <= mouthHalf) weight = 1;
      else if (nx < cheekHalf) weight = 1 - 0.65 * ((nx - mouthHalf) / (cheekHalf - mouthHalf));
      if (weight <= 0) {
        preservedPixels += 1;
        continue;
      }
      const localGap = gap * weight;
      const sourceY = Math.min(height - 1, Math.round(y + localGap));
      const source = (sourceY * width + x) * 4;
      const seam = y < top + 3 ? (y - top) / 3 : 1;
      const blend = seam * Math.min(1, localGap / 2);
      for (let channel = 0; channel < 4; channel += 1) {
        output[index + channel] = Math.round(frame[index + channel] * (1 - blend) + frame[source + channel] * blend);
      }
      if (blend > 0.05) changedPixels += 1;
      else preservedPixels += 1;
    }
  }

  return { frame: output, chinShiftPx: Math.round(gap), changedPixels, preservedPixels };
}

/** Follow a detected face box, then apply the same close. Eyes stay because the close starts at the upper lip. */
export function closeTrackedMouth(input: {
  frame: Uint8ClampedArray;
  width: number;
  height: number;
  rig: FacialRig;
  fromBox: FaceBox;
  toBox: FaceBox;
  amount?: number;
}): CloseMouthResult & { scale: number; rotation: number } {
  const anchors = followFaceBox(input.rig.anchors, input.fromBox, input.toBox);
  const fromLeft = input.rig.anchors.mouthLeft;
  const fromRight = input.rig.anchors.mouthRight;
  const toLeft = anchors.mouthLeft;
  const toRight = anchors.mouthRight;
  const similarity = fromLeft && fromRight && toLeft && toRight
    ? faceSimilarity(fromLeft, fromRight, toLeft, toRight)
    : { scale: 1, rotation: 0, dx: 0, dy: 0 };
  const closed = closeRestingMouth({
    frame: input.frame,
    width: input.width,
    height: input.height,
    anchors,
    amount: input.amount,
  });
  return { ...closed, scale: similarity.scale, rotation: similarity.rotation };
}

/** Dark mouth cavity near the previous opening. This is not a general landmark tracker. */
export function trackMouthBox(input: {
  frame: Uint8ClampedArray;
  width: number;
  height: number;
  previous: FaceBox;
  searchPx?: number;
}): FaceBox {
  const [x, y, w, h] = input.previous;
  const search = input.searchPx ?? 12;
  let best = input.previous;
  let bestScore = Number.POSITIVE_INFINITY;
  const step = 2;
  for (let dy = -search; dy <= search; dy += step) {
    for (let dx = -search; dx <= search; dx += step) {
      const left = Math.max(0, Math.round(x + dx));
      const top = Math.max(0, Math.round(y + dy));
      const right = Math.min(input.width, left + w);
      const bottom = Math.min(input.height, top + h);
      let sum = 0;
      let count = 0;
      for (let py = top; py < bottom; py += 2) {
        for (let px = left; px < right; px += 2) {
          const index = (py * input.width + px) * 4;
          sum += input.frame[index] + input.frame[index + 1] + input.frame[index + 2];
          count += 1;
        }
      }
      const score = count > 0 ? sum / count : Number.POSITIVE_INFINITY;
      if (score < bestScore) {
        bestScore = score;
        best = [left, top, w, h];
      }
    }
  }
  return best;
}

export function mouthBoxFromAnchors(anchors: FacialRig["anchors"]): FaceBox | null {
  const left = anchors.mouthLeft;
  const right = anchors.mouthRight;
  const upper = anchors.upperLip;
  const lower = anchors.lowerLip;
  if (!left || !right || !upper || !lower) return null;
  const x = Math.min(left.x, right.x);
  const y = Math.min(upper.y, lower.y);
  return [x, y, Math.abs(right.x - left.x), Math.max(4, Math.abs(lower.y - upper.y))];
}
