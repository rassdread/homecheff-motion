/**
 * Local CHEFF apron repair with authorized graphic assets.
 * Does not call an image generator.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

async function wordmarkPng(): Promise<Buffer> {
  const logo = await readFile(path.join(process.cwd(), "public/studio/official-series-outro/logo-lockup.png"));
  const cropped = await sharp(logo).extract({ left: 128, top: 32, width: 276, height: 72 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = Buffer.from(cropped.data);
  for (let index = 0; index < pixels.length; index += 4) {
    const lum = (pixels[index]! + pixels[index + 1]! + pixels[index + 2]!) / 3;
    if (lum < 50) {
      pixels[index + 3] = 0;
    } else {
      pixels[index] = 255;
      pixels[index + 1] = 255;
      pixels[index + 2] = 255;
      pixels[index + 3] = Math.min(255, Math.round(lum * 1.15));
    }
  }
  return sharp(pixels, { raw: { width: cropped.info.width, height: cropped.info.height, channels: 4 } }).png().toBuffer();
}

async function chefLettersFromPortrait(portrait: Buffer): Promise<Buffer> {
  const meta = await sharp(portrait).metadata();
  const width = meta.width ?? 1024;
  const height = meta.height ?? 1024;
  const crop = await sharp(portrait)
    .extract({
      left: Math.round(width * 0.40),
      top: Math.round(height * 0.50),
      width: Math.round(width * 0.20),
      height: Math.round(height * 0.08),
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixels = Buffer.from(crop.data);
  for (let index = 0; index < pixels.length; index += 4) {
    const lum = (pixels[index]! + pixels[index + 1]! + pixels[index + 2]!) / 3;
    if (lum > 175) {
      pixels[index] = 255;
      pixels[index + 1] = 255;
      pixels[index + 2] = 255;
      pixels[index + 3] = 255;
    } else {
      pixels[index + 3] = 0;
    }
  }
  return sharp(pixels, { raw: { width: crop.info.width, height: crop.info.height, channels: 4 } }).png().toBuffer();
}

export async function repairCheffApronLocally(input: {
  plate: Buffer;
  authorizedPortrait: Buffer;
}): Promise<Buffer> {
  const meta = await sharp(input.plate).metadata();
  const width = meta.width ?? 1024;
  const height = meta.height ?? 1536;
  const sample = await sharp(input.plate)
    .extract({
      left: Math.round(width * 0.46),
      top: Math.round(height * 0.50),
      width: Math.max(8, Math.round(width * 0.06)),
      height: Math.max(8, Math.round(height * 0.03)),
    })
    .stats();
  const green = {
    r: Math.round(sample.channels[0]?.mean ?? 3),
    g: Math.round(sample.channels[1]?.mean ?? 39),
    b: Math.round(sample.channels[2]?.mean ?? 23),
  };
  const band = {
    left: Math.round(width * 0.38),
    top: Math.round(height * 0.40),
    width: Math.round(width * 0.24),
    height: Math.round(height * 0.09),
  };
  const cover = await sharp({
    create: { width: band.width, height: band.height, channels: 3, background: green },
  }).png().toBuffer();
  const wordmark = await sharp(await wordmarkPng()).resize({ width: Math.round(width * 0.18) }).png().toBuffer();
  const chef = await sharp(await chefLettersFromPortrait(input.authorizedPortrait)).resize({ width: Math.round(width * 0.10) }).png().toBuffer();
  const wordMeta = await sharp(wordmark).metadata();
  const chefMeta = await sharp(chef).metadata();
  return sharp(input.plate)
    .composite([
      { input: cover, left: band.left, top: band.top },
      { input: wordmark, left: Math.round((width - (wordMeta.width ?? 160)) / 2), top: band.top + 8 },
      { input: chef, left: Math.round((width - (chefMeta.width ?? 90)) / 2), top: band.top + 8 + (wordMeta.height ?? 36) + 6 },
    ])
    .png()
    .toBuffer();
}
