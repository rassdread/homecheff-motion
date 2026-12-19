import sharp from "sharp";
import { InferenceSession, Tensor } from "onnxruntime-node";

const frame = process.argv[2];
const model = process.argv[3];
const out = process.argv[4];
const session = await InferenceSession.create(model);
const outputName = session.outputNames[session.outputNames.length - 1];
const { data, info } = await sharp(frame).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const width = info.width;
const height = info.height;
const tile = 320;
const step = 160;
const acc = new Float32Array(width * height);
const weight = new Float32Array(width * height);
const mean = [0.485, 0.456, 0.406];
const std = [0.229, 0.224, 0.225];

async function infer(pixels) {
  const input = new Float32Array(3 * tile * tile);
  for (let i = 0; i < tile * tile; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * tile * tile + i] = (pixels[i * 3 + c] / 255 - mean[c]) / std[c];
  }
  const result = await session.run({ [session.inputNames[0]]: new Tensor("float32", input, [1, 3, tile, tile]) });
  return result[outputName].data;
}

let tiles = 0;
for (let y0 = 0; y0 < height; y0 += step) {
  for (let x0 = 0; x0 < width; x0 += step) {
    const pixels = Buffer.alloc(tile * tile * 3);
    for (let y = 0; y < tile; y += 1) {
      const sy = Math.min(height - 1, y0 + y);
      for (let x = 0; x < tile; x += 1) {
        const sx = Math.min(width - 1, x0 + x);
        const from = (sy * width + sx) * 3;
        const to = (y * tile + x) * 3;
        pixels[to] = data[from];
        pixels[to + 1] = data[from + 1];
        pixels[to + 2] = data[from + 2];
      }
    }
    const pred = await infer(pixels);
    for (let y = 0; y < tile; y += 1) {
      const sy = y0 + y;
      if (sy >= height) continue;
      for (let x = 0; x < tile; x += 1) {
        const sx = x0 + x;
        if (sx >= width) continue;
        const edge = Math.min(x, y, tile - 1 - x, tile - 1 - y) / 40;
        const w = Math.max(0.05, Math.min(1, edge));
        const at = sy * width + sx;
        acc[at] += pred[y * tile + x] * w;
        weight[at] += w;
      }
    }
    tiles += 1;
  }
}
const mask = Buffer.alloc(width * height);
let person = 0;
for (let i = 0; i < mask.length; i += 1) {
  const value = acc[i] / (weight[i] || 1);
  const byte = Math.round(Math.min(1, Math.max(0, value)) * 255);
  mask[i] = byte;
  if (byte > 128) person += 1;
}
await sharp(mask, { raw: { width, height, channels: 1 } }).png().toFile(out);
console.log("tiles", tiles, "person-fraction", (person / mask.length).toFixed(3));
