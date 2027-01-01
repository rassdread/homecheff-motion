import sharp from "sharp";

export async function privateImageThumb(bytes: Buffer, max = 360): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: max, height: max, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 72 })
    .toBuffer();
}

export function wantsPrivateThumb(request: Request): boolean {
  return new URL(request.url).searchParams.get("variant") === "thumb";
}
