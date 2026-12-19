import sharp from "sharp";
import { InferenceSession, Tensor } from "onnxruntime-node";

const frame = process.argv[2];
const model = process.argv[3];
const out = process.argv[4];
const session = await InferenceSession.create(model);
console.log("io", session.inputNames, session.outputNames);
const size = 320;
const { data, info } = await sharp(frame).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const mean = [0.485, 0.456, 0.406];
const std = [0.229, 0.224, 0.225];
const input = new Float32Array(3 * size * size);
for (let y = 0; y < size; y += 1) {
  for (let x = 0; x < size; x += 1) {
    const i = (y * size + x) * info.channels;
    for (let c = 0; c < 3; c += 1) {
      input[c * size * size + y * size + x] = (data[i + c] / 255 - mean[c]) / std[c];
    }
  }
}
const feeds = { [session.inputNames[0]]: new Tensor("float32", input, [1, 3, size, size]) };
const result = await session.run(feeds);
const outputName = session.outputNames[session.outputNames.length - 1];
console.log("using", outputName, result[outputName].dims);
const output = result[outputName].data;
let min = Infinity;
let max = -Infinity;
for (const value of output) {
  if (value < min) min = value;
  if (value > max) max = value;
}
const mask = Buffer.alloc(size * size);
for (let i = 0; i < size * size; i += 1) mask[i] = Math.round(((output[i] - min) / (max - min || 1)) * 255);
await sharp(mask, { raw: { width: size, height: size, channels: 1 } }).resize(info.width, info.height, { fit: "fill" }).png().toFile(out);
const full = await sharp(frame).metadata();
await sharp(mask, { raw: { width: size, height: size, channels: 1 } }).resize(full.width, full.height).png().toFile(out);
console.log("wrote", out, "range", min, max, "frame", full.width, full.height);
