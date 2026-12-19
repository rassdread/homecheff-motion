import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { InferenceSession, Tensor } from "onnxruntime-node";

const framesDir = process.argv[2];
const modelPath = process.argv[3];
const outDir = process.argv[4];
const started = Date.now();
const session = await InferenceSession.create(modelPath);
const outputName = session.outputNames[session.outputNames.length - 1];
const inputName = session.inputNames[0];
const size = 320;
const mean = [0.485, 0.456, 0.406];
const std = [0.229, 0.224, 0.225];

async function maskOf(raw, width, height, x0, cropWidth) {
  const scale = size / height;
  const fittedWidth = Math.max(1, Math.round(cropWidth * scale));
  const padX = Math.floor((size - fittedWidth) / 2);
  const resized = await sharp(raw, { raw: { width, height, channels: 3 } })
    .extract({ left: x0, top: 0, width: cropWidth, height })
    .resize(fittedWidth, size)
    .removeAlpha()
    .raw()
    .toBuffer();
  const square = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < fittedWidth; x += 1) {
      const from = (y * fittedWidth + x) * 3;
      const to = (y * size + x + padX) * 3;
      square[to] = resized[from];
      square[to + 1] = resized[from + 1];
      square[to + 2] = resized[from + 2];
    }
  }
  const input = new Float32Array(3 * size * size);
  for (let i = 0; i < size * size; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * size * size + i] = (square[i * 3 + c] / 255 - mean[c]) / std[c];
  }
  const result = await session.run({ [inputName]: new Tensor("float32", input, [1, 3, size, size]) });
  const small = result[outputName].data;
  const up = Buffer.alloc(cropWidth * height);
  for (let y = 0; y < height; y += 1) {
    const sy = Math.min(size - 1, Math.floor(y * scale));
    for (let x = 0; x < cropWidth; x += 1) {
      const sx = Math.min(size - 1, padX + Math.floor(x * scale));
      up[y * cropWidth + x] = Math.round(Math.min(1, Math.max(0, small[sy * size + sx])) * 255);
    }
  }
  return up;
}

const names = (await readdir(framesDir)).filter((name) => name.endsWith(".png")).sort();
const limit = Number(process.argv[5] || 0);
if (limit > 0) names.splice(limit);
for (let index = 0; index < names.length; index += 1) {
  const { data, info } = await sharp(path.join(framesDir, names[index])).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const crop = Math.round(width * 0.56);
  const rightX = width - crop;
  const left = await maskOf(data, width, height, 0, crop);
  const right = await maskOf(data, width, height, rightX, crop);
  const person = (value) => value > 128;
  const cheff = Buffer.alloc(width * height * 4);
  const rasta = Buffer.alloc(width * height * 4);
  const mask = Buffer.alloc(width * height * 3);
  const background = Buffer.alloc(width * height * 3);
  const tint = Buffer.alloc(width * height * 3);
  const shifted = Buffer.alloc(width * height * 3);
  const rebuild = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * 3;
      const rastaOn = x < crop && person(left[y * crop + x]);
      const cheffOn = x >= rightX && person(right[y * crop + (x - rightX)]);
      const at = y * width + x;
      background[src] = cheffOn || rastaOn ? 0 : data[src];
      background[src + 1] = cheffOn || rastaOn ? 0 : data[src + 1];
      background[src + 2] = cheffOn || rastaOn ? 0 : data[src + 2];
      rebuild[src] = data[src];
      rebuild[src + 1] = data[src + 1];
      rebuild[src + 2] = data[src + 2];
      tint[src] = cheffOn ? Math.min(255, data[src] + 70) : data[src];
      tint[src + 1] = data[src + 1];
      tint[src + 2] = cheffOn ? Math.max(0, data[src + 2] - 40) : data[src + 2];
      const fromX = Math.min(width - 1, x + 36);
      const from = (y * width + fromX) * 3;
      const shiftedCheff = fromX >= rightX && person(right[y * crop + (fromX - rightX)]);
      shifted[src] = shiftedCheff ? data[from] : data[src];
      shifted[src + 1] = shiftedCheff ? data[from + 1] : data[src + 1];
      shifted[src + 2] = shiftedCheff ? data[from + 2] : data[src + 2];
      mask[src] = rastaOn ? 40 : 0;
      mask[src + 1] = cheffOn ? 180 : 0;
      mask[src + 2] = rastaOn || cheffOn ? 40 : 0;
      const put = (target, on) => {
        const p = at * 4;
        target[p] = data[src];
        target[p + 1] = data[src + 1];
        target[p + 2] = data[src + 2];
        target[p + 3] = on ? 255 : 0;
      };
      put(rasta, rastaOn);
      put(cheff, cheffOn);
    }
  }
  const base = path.join(outDir, String(index).padStart(4, "0"));
  await Promise.all([
    sharp(rasta, { raw: { width, height, channels: 4 } }).png().toFile(`${base}-rasta.png`),
    sharp(cheff, { raw: { width, height, channels: 4 } }).png().toFile(`${base}-cheff.png`),
    sharp(mask, { raw: { width, height, channels: 3 } }).png().toFile(`${base}-mask.png`),
    sharp(background, { raw: { width, height, channels: 3 } }).png().toFile(`${base}-bg.png`),
    sharp(rebuild, { raw: { width, height, channels: 3 } }).png().toFile(`${base}-rebuild.png`),
    sharp(tint, { raw: { width, height, channels: 3 } }).png().toFile(`${base}-tint.png`),
    sharp(shifted, { raw: { width, height, channels: 3 } }).png().toFile(`${base}-shift.png`),
  ]);
  if (index % 20 === 0) console.log("frame", index, "seconds", ((Date.now() - started) / 1000).toFixed(1));
}
await writeFile(path.join(outDir, "report.json"), JSON.stringify({
  frames: names.length,
  seconds: (Date.now() - started) / 1000,
  model: "u2net",
  providerRequests: 0,
}, null, 2));
console.log("done", names.length, ((Date.now() - started) / 1000).toFixed(1));
