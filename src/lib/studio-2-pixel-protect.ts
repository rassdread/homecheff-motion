/**
 * After a provider edit, only the allowed pixels may change.
 * The mask is local. A prompt is not a pixel lock.
 */

export type PixelReport = {
  width: number;
  height: number;
  allowedChanged: number;
  protectedChanged: number;
  protectedPixels: number;
};

/** White or high values in the mask are the only pixels an edit may replace. */
export function compositeRgba(
  original: Uint8Array,
  edited: Uint8Array,
  mask: Uint8Array,
  width: number,
  height: number,
): { image: Uint8Array; report: PixelReport } {
  const count = width * height;
  if (original.length < count * 4 || edited.length < count * 4 || mask.length < count * 4) {
    throw new Error("PIXEL_BUFFER_TOO_SMALL");
  }
  const image = new Uint8Array(original);
  let allowedChanged = 0;
  let protectedChanged = 0;
  let protectedPixels = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    const editable = mask[offset] > 127;
    if (!editable) {
      protectedPixels += 1;
      continue;
    }
    const changed = original[offset] !== edited[offset]
      || original[offset + 1] !== edited[offset + 1]
      || original[offset + 2] !== edited[offset + 2];
    image[offset] = edited[offset];
    image[offset + 1] = edited[offset + 1];
    image[offset + 2] = edited[offset + 2];
    image[offset + 3] = 255;
    if (changed) allowedChanged += 1;
  }
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    if (mask[offset] > 127) continue;
    if (image[offset] !== original[offset] || image[offset + 1] !== original[offset + 1] || image[offset + 2] !== original[offset + 2]) {
      protectedChanged += 1;
    }
  }
  return { image, report: { width, height, allowedChanged, protectedChanged, protectedPixels } };
}

export type PixelDifference = {
  sameSize: boolean;
  insideChanged: number;
  outsideChanged: number;
  outsidePercent: number;
  maxDelta: number;
  meanDeltaInside: number;
  meanDeltaOutside: number;
  outsideChangedAbove12: number;
};

export function compareRgba(
  original: Uint8Array,
  edited: Uint8Array,
  mask: Uint8Array,
  width: number,
  height: number,
): PixelDifference {
  const count = width * height;
  let insideChanged = 0;
  let outsideChanged = 0;
  let outsideChangedAbove12 = 0;
  let protectedPixels = 0;
  let maxDelta = 0;
  let insideSum = 0;
  let outsideSum = 0;
  let insideCount = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    const delta = Math.max(
      Math.abs(original[offset] - edited[offset]),
      Math.abs(original[offset + 1] - edited[offset + 1]),
      Math.abs(original[offset + 2] - edited[offset + 2]),
    );
    if (delta > maxDelta) maxDelta = delta;
    const editable = mask[offset] > 127;
    if (editable) {
      insideCount += 1;
      insideSum += delta;
      if (delta > 0) insideChanged += 1;
    } else {
      protectedPixels += 1;
      outsideSum += delta;
      if (delta > 0) outsideChanged += 1;
      if (delta > 12) outsideChangedAbove12 += 1;
    }
  }
  return {
    sameSize: true,
    insideChanged,
    outsideChanged,
    outsidePercent: protectedPixels === 0 ? 0 : Math.round((outsideChanged / protectedPixels) * 100000) / 1000,
    maxDelta,
    meanDeltaInside: insideCount === 0 ? 0 : Math.round((insideSum / insideCount) * 100) / 100,
    meanDeltaOutside: protectedPixels === 0 ? 0 : Math.round((outsideSum / protectedPixels) * 100) / 100,
    outsideChangedAbove12,
  };
}
