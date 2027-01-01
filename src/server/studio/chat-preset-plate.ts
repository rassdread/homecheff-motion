import sharp from "sharp";
import { fetchOpenAiImageEdits, resolveLiveImageEditModel } from "@/lib/openai-image-generation";
import { privateChatPhoto } from "@/server/studio/chat-photo-motion-quote";

export function plateEditSize(ratio: number): "1024x1024" | "1024x1536" | "1536x1024" {
  if (ratio < 0.9) return "1024x1536";
  if (ratio > 1.1) return "1536x1024";
  return "1024x1024";
}

/** Vidu keeps the start-frame ratio. Fit the plate to the source photo before animation. */
export async function fitPlateToSourceRatio(plate: Buffer, ratio: number): Promise<Buffer> {
  const image = sharp(plate, { limitInputPixels: 40_000_000 }).rotate();
  const meta = await image.metadata();
  if (!meta.width || !meta.height || !(ratio > 0)) throw new Error("PRESET_PLATE_UNAVAILABLE");
  let width = meta.width;
  let height = meta.height;
  if (Math.abs(width / height / ratio - 1) > 0.01) {
    if (width / height > ratio) width = Math.max(2, Math.round(height * ratio));
    else height = Math.max(2, Math.round(width / ratio));
  }
  const minSide = Math.min(width, height);
  if (minSide < 1080) {
    const scale = 1080 / minSide;
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  width -= width % 2;
  height -= height % 2;
  return image.resize(width, height, { fit: "contain", background: { r: 18, g: 28, b: 24 } }).jpeg({ quality: 90 }).toBuffer();
}

export async function preparePresetScenePlate(input: {
  ownerId: string;
  imageId: string;
  prompt: string;
  extraImageIds?: string[];
}): Promise<Buffer> {
  const source = await privateChatPhoto(input.ownerId, input.imageId);
  const extras = [];
  for (const id of input.extraImageIds ?? []) {
    const extra = await privateChatPhoto(input.ownerId, id).catch(() => null);
    if (!extra) continue;
    extras.push({
      buffer: await extra.image.rotate().jpeg({ quality: 90 }).toBuffer(),
      filename: `${id}.jpg`,
      contentType: "image/jpeg",
    });
  }
  const jpeg = await source.image.rotate().jpeg({ quality: 90 }).toBuffer();
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("PRESET_PLATE_UNAVAILABLE");
  const response = await fetchOpenAiImageEdits({
    apiKey,
    forceLiveProvider: true,
    edit: {
      model: resolveLiveImageEditModel(),
      prompt: input.prompt,
      size: plateEditSize(source.ratio),
      imageBuffer: jpeg,
      imageFilename: "source.jpg",
      imageContentType: "image/jpeg",
      additionalImages: extras,
      inputFidelity: "high",
      n: 1,
      quality: "high",
      outputFormat: "jpeg",
    },
    logContext: { helperPath: "preparePresetScenePlate", route: "chat-photo-motion" },
  });
  const payload = (await response.json().catch(() => null)) as { data?: Array<{ b64_json?: string }> } | null;
  const encoded = payload?.data?.[0]?.b64_json;
  if (!response.ok || !encoded) throw new Error("PRESET_PLATE_UNAVAILABLE");
  return fitPlateToSourceRatio(Buffer.from(encoded, "base64"), source.ratio);
}
