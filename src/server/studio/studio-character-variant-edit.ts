/**
 * One confirmed targeted portrait edit for an existing character variant.
 * The result is stored as a candidate look for review. Defaults stay unchanged.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { parseCharacterLooks, upsertCharacterLook } from "@/lib/studio-2-character";
import {
  planCharacterVariantTurn,
  type CharacterVariantCandidate,
} from "@/lib/studio-character-identity-variants";
import { LIVE_IMAGE_EDIT_MAX_USD } from "@/lib/studio-cost-estimates";
import { isolatedCertificationAllowed, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { isBlobStorageUrl } from "@/lib/studio-media-classification";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";
import { billProviderAction } from "@/server/studio-account/bill-provider-action";
import { generateImageBuffersFromPrompt } from "@/server/studio/studio-image-generation-core";
import { uploadStudioAssetReferenceBuffers } from "@/server/studio/studio-asset-reference-blob";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { ensureIsolatedCertificationWallet } from "@/server/studio/isolated-cert-wallet";
import { updateStudioCharacter } from "@/server/studio/studio-character-service";
import type { SessionUser } from "@/server/auth/session";

const REVIEW_LOOK_ID = "targeted-review";
const MAX_HC = 14;

function reviewLookIdForMessage(message: string): string {
  let hash = 2166136261;
  for (const char of message.trim().toLocaleLowerCase("nl")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${REVIEW_LOOK_ID}-${(hash >>> 0).toString(16)}`;
}

async function storedImageDataUrl(ownerId: string, stored: string | null | undefined, seen = new Set<string>()): Promise<string | null> {
  const value = stored?.trim() ?? "";
  if (!value || seen.has(value)) return null;
  seen.add(value);
  if (value.startsWith("data:image/")) return value;
  const libraryId = value.match(/\/api\/studio\/library\/media\/([^/?#]+)/)?.[1];
  if (libraryId) {
    const asset = await getLibraryAssetForOwner(libraryId, ownerId);
    if (!asset) return null;
    return storedImageDataUrl(ownerId, asset.downloadUrl || asset.previewUrl, seen);
  }
  const lookMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=look&refId=([^&]+)/);
  if (lookMatch) {
    const characterId = decodeURIComponent(lookMatch[1] ?? "");
    const lookId = decodeURIComponent(lookMatch[2] ?? "");
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId, ownerId },
      select: { appearanceMemory: true },
    });
    const look = parseCharacterLooks(row?.appearanceMemory ?? "").looks.find((item) => item.id === lookId);
    return storedImageDataUrl(ownerId, look?.imageUrl || (look?.assetId ? `/api/studio/library/media/${look.assetId}` : null), seen);
  }
  const portraitMatch = value.match(/\/api\/studio\/characters\/([^/?#]+)\/media\?kind=portrait/);
  if (portraitMatch) {
    const characterId = decodeURIComponent(portraitMatch[1] ?? "");
    const row = await prisma.studioCharacter.findFirst({
      where: { id: characterId, ownerId },
      select: { referenceImageUrl: true },
    });
    return storedImageDataUrl(ownerId, row?.referenceImageUrl, seen);
  }
  if (value.startsWith("https://") && isBlobStorageUrl(value)) {
    const upstream = await fetchStudioBlob(value);
    if (!upstream.ok) return null;
    const bytes = Buffer.from(await upstream.arrayBuffer());
    const mime = upstream.headers.get("content-type") || "image/png";
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }
  return null;
}

async function variantImageDataUrl(ownerId: string, variant: CharacterVariantCandidate): Promise<string | null> {
  if (variant.lookId && variant.characterId) {
    const row = await prisma.studioCharacter.findFirst({
      where: { id: variant.characterId, ownerId },
      select: { appearanceMemory: true },
    });
    const look = parseCharacterLooks(row?.appearanceMemory ?? "").looks.find((item) => item.id === variant.lookId);
    return storedImageDataUrl(ownerId, look?.imageUrl || (look?.assetId ? `/api/studio/library/media/${look.assetId}` : variant.portraitUrl));
  }
  if (variant.characterId) {
    const row = await prisma.studioCharacter.findFirst({
      where: { id: variant.characterId, ownerId },
      select: { referenceImageUrl: true },
    });
    return storedImageDataUrl(ownerId, row?.referenceImageUrl);
  }
  return storedImageDataUrl(ownerId, variant.portraitUrl);
}

function reviewPrompt(message: string, identityName: string, clothingName: string | null): string {
  return [
    `Photorealistic full portrait edit of the same adult woman ${identityName}.`,
    "Keep her existing face, identity, body proportions, clothing and personality as much as possible.",
    "Change only the requested appearance traits.",
    "Photorealistic human proportions. Natural makeup, no exaggerated retouching.",
    "No beret, no work apron, no paintbrush, no palette, no extra people, no invented logos.",
    clothingName
      ? `The second image is clothing reference only (${clothingName}): use its clothing, do not copy its 3D face, beret, cartoon style or mascot proportions.`
      : "Keep the clothing already visible in the source portrait.",
    `Customer instruction: ${message.trim()}`,
  ].filter(Boolean).join(" ");
}

export async function executeTargetedCharacterVariantEdit(input: {
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null };
  message: string;
  confirmed?: boolean;
}): Promise<
  | {
    ok: true;
    reused: boolean;
    paidGenerationStarted: boolean;
    providerCalls: number;
    hcConsumed: number;
    previewUrl: string | null;
    lookId: string | null;
    identityId: string | null;
    defaultUnchanged: true;
    canonicalSaved: false;
    reply: string;
  }
  | { ok: false; code: string; paidGenerationStarted: false; providerCalls: 0; hcConsumed: 0 }
> {
  const message = input.message.trim();
  if (!message) return { ok: false, code: "MESSAGE_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const memory = await loadDirectorMemory(input.viewer.id);
  const turn = planCharacterVariantTurn({ message, characters: memory.characters });
  if (!turn.targetedEdit || !turn.selected) {
    return { ok: false, code: "VARIANT_EDIT_NOT_REQUESTED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const hc = activeActionHc("image_edit") ?? 14;
  if (hc > MAX_HC || LIVE_IMAGE_EDIT_MAX_USD > 0.25) {
    return { ok: false, code: "BUDGET_EXCEEDED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const identityId = turn.selected.identityId;
  const identity = await prisma.studioCharacter.findFirst({
    where: { id: identityId, ownerId: input.viewer.id },
    select: { id: true, name: true, appearanceMemory: true, voiceProfile: true, referenceImageUrl: true },
  });
  if (!identity) return { ok: false, code: "CHARACTER_NOT_FOUND", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const lookId = reviewLookIdForMessage(message);
  const existingLook = parseCharacterLooks(identity.appearanceMemory).looks.find((look) => look.id === lookId && look.imageUrl);
  if (existingLook) {
    return {
      ok: true,
      reused: true,
      paidGenerationStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
      previewUrl: `/api/studio/characters/${identity.id}/media?kind=look&refId=${lookId}`,
      lookId,
      identityId: identity.id,
      defaultUnchanged: true,
      canonicalSaved: false,
      reply: "Deze uitvoering staat klaar ter beoordeling. Het standaardpersonage is niet gewijzigd.",
    };
  }
  if (input.confirmed !== true) {
    return {
      ok: true,
      reused: false,
      paidGenerationStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
      previewUrl: turn.selected.portraitUrl,
      lookId: null,
      identityId,
      defaultUnchanged: true,
      canonicalSaved: false,
      reply: turn.replyNl,
    };
  }
  if (isolatedCertificationAllowed(input.viewer.email) && !isolatedCertificationPaidAllowed(input.viewer.email)) {
    return { ok: false, code: "CERT_APPROVAL_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (isolatedCertificationPaidAllowed(input.viewer.email)) {
    await ensureIsolatedCertificationWallet({ userId: input.viewer.id, email: input.viewer.email });
  }
  const source = await variantImageDataUrl(input.viewer.id, turn.selected);
  if (!source) return { ok: false, code: "IDENTITY_REFERENCE_UNREADABLE", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  let clothingUrl: string | null = null;
  if (turn.clothingReference) {
    clothingUrl = await variantImageDataUrl(input.viewer.id, turn.clothingReference);
    if (!clothingUrl) return { ok: false, code: "CLOTHING_REFERENCE_UNREADABLE", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const billed = await billProviderAction({
    user: { id: input.viewer.id, email: input.viewer.email ?? "", role: input.viewer.role },
    actionType: "image_edit",
    confirmed: true,
    storage: { kind: "none" },
    execute: async () => {
      const generated = await generateImageBuffersFromPrompt({
        prompt: reviewPrompt(message, turn.identityName ?? identity.name, turn.clothingReference?.name ?? null),
        correlationId: randomUUID(),
        ownerId: input.viewer.id,
        sourceImageUrl: source,
        generationIntent: "TRANSFORM_EXISTING_ASSET",
        identityLockLevel: 2,
        aspectRatio: "9:16",
        referenceImages: clothingUrl
          ? [{
            url: clothingUrl,
            entityId: turn.clothingReference?.id ?? "clothing-reference",
            role: "clothing",
            exactness: "STYLE_REFERENCE_ONLY",
          }]
          : undefined,
      });
      return uploadStudioAssetReferenceBuffers({
        ownerId: input.viewer.id,
        kind: "character",
        generationId: randomUUID().replace(/-/g, "").slice(0, 24),
        imageBuffer: generated.imageBuffer,
        thumbnailBuffer: generated.thumbnailBuffer,
        imageContentType: generated.contentType,
        thumbContentType: generated.contentType,
        promptSummary: "Gerichte personagebewerking ter beoordeling",
        sourceAssetName: turn.selected?.name ?? identity.name,
      });
    },
    isFailure: (result) => !result.referenceImageUrl,
  });
  if ("blocked" in billed) {
    const body = await billed.blocked.json().catch(() => ({ code: "BILLING_BLOCKED" })) as { code?: string };
    return { ok: false, code: body.code ?? "BILLING_BLOCKED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (billed.billing.estimatedCredits > MAX_HC) {
    return { ok: false, code: "BUDGET_EXCEEDED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const nextMemory = upsertCharacterLook(identity.appearanceMemory, {
    id: lookId,
    name: `${turn.identityName ?? "Personage"} fotorealistisch ter beoordeling ${lookId.slice(-6)}`,
    clothing: "lila blouse, nette pantalon",
    hair: "lange volle natuurlijke krullen met subtiele honingblonde highlights",
    accessories: "",
    isDefault: false,
    status: "candidate",
    imageUrl: billed.result.referenceImageUrl,
    style: "fotorealistisch",
    origin: "gerichte bewerking ter beoordeling",
    createdAt: new Date().toISOString(),
    sourceCharacterId: turn.selected.characterId ?? identity.id,
  });
  const updated = await updateStudioCharacter(identity.id, input.viewer, { appearanceMemory: nextMemory });
  if ("error" in updated) {
    return { ok: false, code: updated.error.code, paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  return {
    ok: true,
    reused: false,
    paidGenerationStarted: true,
    providerCalls: 1,
    hcConsumed: billed.billing.estimatedCredits,
    previewUrl: `/api/studio/characters/${identity.id}/media?kind=look&refId=${lookId}`,
    lookId,
    identityId: identity.id,
    defaultUnchanged: true,
    canonicalSaved: false,
    reply: "Het volledige portret staat klaar ter beoordeling. Het wordt pas de canonieke fotorealistische uitvoering na jouw goedkeuring.",
  };
}
