import { createHash } from "node:crypto";
import sharp from "sharp";
import { downloadStudioMedia, isPrivateBlobConfigured, isPrivateBlobUrl } from "@/lib/vercel-blob-config";
import { buildCustomerProposal, type ProposalReference } from "@/lib/studio-2-customer-proposal";
import { quoteMotionProjectHc } from "@/lib/studio-production-price-catalog";
import { detectMotionActionPresetFromMessage } from "@/lib/motion-action-presets";
import { presetFollowUpBlocked, studioPresetProposal } from "@/lib/studio-preset-proposal";
import { presetFreeText, presetPlatePrompt, presetRecipeMotionPrompt, quoteStudioPresetRecipe } from "@/lib/studio-preset-recipe";
import type { PresetSoundtrack } from "@/lib/studio-preset-soundtrack";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { prisma } from "@/lib/prisma";
import { storedImageDataUrl } from "@/server/studio/studio-character-media-data";

const IMAGE_LIMIT = 10 * 1024 * 1024 - 1;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function boundedMedia(response: Response, limit: number): Promise<Buffer> {
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw new Error("MEDIA_UNAVAILABLE");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) throw new Error("MEDIA_TOO_LARGE");
      chunks.push(value);
    }
    if (!length) throw new Error("MEDIA_UNAVAILABLE");
    return Buffer.concat(chunks, length);
  } finally {
    await reader.cancel();
  }
}

async function photoFromBuffer(file: Buffer) {
  const image = sharp(file, { limitInputPixels: 40_000_000 });
  const info = await image.metadata();
  if (!info.width || !info.height || !IMAGE_TYPES.has(`image/${info.format}`) || (info.pages ?? 1) !== 1) {
    throw new Error("MOTION_PHOTO_REQUIRED");
  }
  const rotated = (info.orientation ?? 1) >= 5;
  const ratio = rotated ? info.height / info.width : info.width / info.height;
  if (ratio <= 0.25 || ratio >= 4) throw new Error("EXACT_OUTPUT_UNAVAILABLE");
  return { image, ratio, sourceHash: createHash("sha256").update(file).digest("hex") };
}

async function privateCharacterPortrait(ownerId: string, characterId: string) {
  const { customerOwnsLibraryReference } = await import("@/server/studio-library/library-selection-guard");
  if (!(await customerOwnsLibraryReference(ownerId, { kind: "character", id: characterId }))) {
    throw new Error("MOTION_PHOTO_REQUIRED");
  }
  const row = await prisma.studioCharacter.findFirst({
    where: { id: characterId },
    select: { id: true, referenceImageUrl: true },
  });
  if (!row?.referenceImageUrl) throw new Error("MOTION_PHOTO_REQUIRED");
  const dataUrl = await storedImageDataUrl(ownerId, row.referenceImageUrl);
  const encoded = dataUrl?.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/)?.[1];
  if (!encoded) throw new Error("MOTION_PHOTO_REQUIRED");
  const file = Buffer.from(encoded, "base64");
  if (!file.length || file.length > IMAGE_LIMIT) throw new Error("MOTION_PHOTO_REQUIRED");
  const jpeg = await sharp(file, { limitInputPixels: 40_000_000 }).rotate().jpeg({ quality: 90 }).toBuffer();
  return { asset: { id: row.id }, ...(await photoFromBuffer(jpeg)) };
}

export async function privateChatPhoto(ownerId: string, imageId: string) {
  if (!isPrivateBlobConfigured()) throw new Error("MOTION_PHOTO_REQUIRED");
  const asset = await getLibraryAssetForOwner(imageId, ownerId);
  const raw = asset?.downloadUrl || asset?.previewUrl;
  if (asset && asset.family === "image" && IMAGE_TYPES.has(asset.mimeType) &&
      asset.backingStore === "blob_manifest" && raw && isPrivateBlobUrl(raw)) {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.port || url.username || url.password ||
        !url.hostname.endsWith(".private.blob.vercel-storage.com") ||
        ![`/studio/${ownerId}/`, `/production/${ownerId}/`].some((prefix) => url.pathname.startsWith(prefix))) {
      throw new Error("MOTION_PHOTO_REQUIRED");
    }
    const file = await boundedMedia(await downloadStudioMedia(url.href, 15_000), IMAGE_LIMIT);
    return { asset, ...(await photoFromBuffer(file)) };
  }
  return privateCharacterPortrait(ownerId, imageId);
}

export type ChatPhotoMotionQuote = {
  imageId: string;
  sourceHash: string;
  prompt: string;
  durationSeconds: number;
  priceHc: number;
  hash: string;
  presetId?: string;
  soundtrack?: PresetSoundtrack | null;
  preparePlate?: boolean;
  platePrompt?: string;
  extraImageIds?: string[];
  ambiencePrompt?: string | null;
  title?: string;
};

export function chatPhotoReference(raw: unknown): ProposalReference | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, kind, role, segment } = raw as Partial<ProposalReference>;
  if ((kind !== "image" && kind !== "character") || typeof id !== "string" || !/^[\w-]{1,120}$/.test(id) ||
      (role != null && role !== "reference" && role !== "start") || (segment != null && segment !== 1)) return null;
  return { kind, id, role, segment };
}

/** Rebuild the same narrow checkout contract on both preview and confirmation. */
export async function quoteChatPhotoMotion(input: {
  ownerId: string;
  messages: string[];
  reference: ProposalReference;
  locale: "nl" | "en";
  presetId?: string | null;
  references?: ProposalReference[];
}): Promise<ChatPhotoMotionQuote> {
  const { ownerId, messages, reference, locale } = input;
  const presetId = typeof input.presetId === "string" ? input.presetId.trim() : "";
  if (presetId) return quoteChatPresetMotion({ ownerId, messages, reference, locale, presetId, references: input.references ?? [reference] });
  if (messages.some((message) => detectMotionActionPresetFromMessage(message))) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  const proposal = buildCustomerProposal({ messages, references: [reference], locale });
  const action = proposal.basicAction;
  if (messages.join("\n").length > 15_000 || action?.kind !== "image_to_video" ||
      !action.prompt.trim() || action.prompt.length > 20_000 ||
      proposal.questions.length || proposal.referencePlan?.missing.length) {
    throw new Error("EXACT_OUTPUT_UNAVAILABLE");
  }
  const priceHc = quoteMotionProjectHc({ resolution: "1080p", durationSeconds: action.durationSeconds });
  if (!priceHc || priceHc !== action.hc || !proposal.totalKnown || proposal.totalHc !== priceHc) throw new Error("PRICE_REQUIRED");
  const source = await privateChatPhoto(ownerId, action.imageId);
  const requestedRatio = action.aspect === "9:16" ? 9 / 16 : action.aspect === "16:9" ? 16 / 9 : null;
  if (requestedRatio && Math.abs(source.ratio / requestedRatio - 1) > 0.01) throw new Error("EXACT_OUTPUT_UNAVAILABLE");
  const contract = { imageId: action.imageId, sourceHash: source.sourceHash, prompt: action.prompt, durationSeconds: action.durationSeconds, priceHc };
  const hash = createHash("sha256").update(JSON.stringify(["chat-photo-motion-v1", ownerId, contract])).digest("hex");
  return { ...contract, hash };
}

async function quoteChatPresetMotion(input: {
  ownerId: string;
  messages: string[];
  reference: ProposalReference;
  locale: "nl" | "en";
  presetId: string;
  references: ProposalReference[];
}): Promise<ChatPhotoMotionQuote> {
  const preset = studioPresetProposal(input.presetId);
  const quoted = quoteStudioPresetRecipe(input.presetId, input.messages);
  const recipe = quoted?.recipe;
  const promptBody = recipe && quoted ? presetRecipeMotionPrompt(recipe, quoted.choices) : null;
  if (!preset?.orderable || !recipe || !promptBody || !preset.seconds || preset.checkoutHc == null) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  if (!quoted) throw new Error("EXACT_OUTPUT_UNAVAILABLE");
  if (presetFollowUpBlocked(input.messages, input.locale)) throw new Error("EXACT_OUTPUT_UNAVAILABLE");
  const prompt = [promptBody, ...presetFreeText(recipe, input.messages)].join("\n");
  if (input.messages.join("\n").length > 15_000 || prompt.length > 20_000) throw new Error("EXACT_OUTPUT_UNAVAILABLE");
  const priceHc = quoted.totalHc;
  if (!priceHc) throw new Error("PRICE_REQUIRED");
  const source = await privateChatPhoto(input.ownerId, input.reference.id);
  const extraImageIds = input.references
    .filter((item) => item.kind === "image" && item.id !== input.reference.id && (item.role === "outfit" || item.role === "product" || item.role === "reference"))
    .map((item) => item.id);
  for (const id of extraImageIds) await privateChatPhoto(input.ownerId, id);
  const soundtrack = quoted.soundtrack;
  if (preset.delivery === "complete" && !soundtrack && !quoted.ambience && quoted.choices.sound !== "none") throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  const contract = {
    imageId: input.reference.id,
    sourceHash: source.sourceHash,
    prompt,
    durationSeconds: preset.seconds,
    priceHc,
    presetId: preset.id,
    soundtrack,
    preparePlate: recipe.preparePlate,
    platePrompt: presetPlatePrompt(recipe, quoted.choices),
    extraImageIds,
    ambiencePrompt: quoted.ambience?.prompt ?? null,
    title: recipe.title,
  };
  const hash = createHash("sha256").update(JSON.stringify(["chat-photo-motion-v1", input.ownerId, contract])).digest("hex");
  return { ...contract, hash };
}
