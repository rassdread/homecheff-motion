import { fetchOpenAiImageEdits, resolveLiveImageEditModel } from "@/lib/openai-image-generation";
import { privateChatPhoto } from "@/server/studio/chat-photo-motion-quote";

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
      size: "1024x1536",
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
  return Buffer.from(encoded, "base64");
}
