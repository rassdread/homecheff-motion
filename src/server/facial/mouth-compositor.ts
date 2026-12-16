/**
 * Local mouth replacement. It pastes a supplied patch inside a feathered ellipse.
 * It does not generate a mouth and it does not invent pixels outside that ellipse.
 */

export type MouthEllipse = {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  feather: number;
};

export function compositeMouthPatch(input: {
  frame: Uint8ClampedArray;
  width: number;
  height: number;
  patch: Uint8ClampedArray;
  ellipse: MouthEllipse;
}): { changedPixels: number; preservedPixels: number } {
  const { frame, width, height, patch, ellipse } = input;
  let changedPixels = 0;
  let preservedPixels = 0;
  const feather = Math.max(1, ellipse.feather);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x - ellipse.centerX) / Math.max(1, ellipse.radiusX);
      const ny = (y - ellipse.centerY) / Math.max(1, ellipse.radiusY);
      const distance = Math.hypot(nx, ny);
      const index = (y * width + x) * 4;
      if (distance >= 1) {
        preservedPixels += 1;
        continue;
      }
      const alpha = distance <= 1 - feather / Math.max(ellipse.radiusX, ellipse.radiusY)
        ? 1
        : Math.max(0, Math.min(1, (1 - distance) / (feather / Math.max(ellipse.radiusX, ellipse.radiusY))));
      const px = Math.min(width - 1, Math.max(0, x));
      const py = Math.min(height - 1, Math.max(0, y));
      const source = (py * width + px) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const next = patch[source + channel] ?? frame[index + channel];
        frame[index + channel] = Math.round(frame[index + channel] * (1 - alpha) + next * alpha);
      }
      if (alpha > 0) changedPixels += 1;
      else preservedPixels += 1;
    }
  }
  return { changedPixels, preservedPixels };
}
