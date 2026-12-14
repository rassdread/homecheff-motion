import sharp from "sharp";

/** Selected pixels use alpha 0, the documented edit region for the image edit endpoint. */
export async function selectionToOpenAiMask(maskBuffer: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(maskBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  const alphaIdx = channels - 1;
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += channels) {
    const selected = (data[i + alphaIdx] ?? 0) > 24;
    const value = selected ? 0 : 255;
    out[i] = value;
    out[i + 1] = value;
    out[i + 2] = value;
    out[i + alphaIdx] = selected ? 0 : 255;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels } }).png().toBuffer();
}

/**
 * Copy the source pixels back wherever the selection is empty.
 * The provider mask is guidance; this is the pixel lock for the untouched region.
 */
export async function restorePixelsOutsideSelection(source: Buffer, edited: Buffer, selection: Buffer): Promise<Buffer> {
  const meta = await sharp(source).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 1 || height < 1) return edited;
  const src = await sharp(source).resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const edit = await sharp(edited).resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const mask = await sharp(selection).resize(width, height, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaIdx = mask.info.channels - 1;
  const out = Buffer.from(edit);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const selected = (mask.data[pixel * mask.info.channels + alphaIdx] ?? 0) > 24;
    if (selected) continue;
    const o = pixel * 3;
    out[o] = src[o] ?? 0;
    out[o + 1] = src[o + 1] ?? 0;
    out[o + 2] = src[o + 2] ?? 0;
  }
  return sharp(out, { raw: { width, height, channels: 3 } }).png().toBuffer();
}
