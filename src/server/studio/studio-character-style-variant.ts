/**
 * Style-variant records and paid portrait conversion.
 * The original character stays. Locks are copied. Paid conversion starts only after confirmation.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { characterPortraitConverted, findOwnedRealisticVariant, inheritCharacterLocks, officialCanonicalCharacterName, stampParentCharacterId, styleConversionRequestedCanonicalNames, styleVariantPortraitPending, variantRecordName } from "@/lib/studio-character-production-lock";
import { planCharacterStyleConversion, type CharacterStyleTarget } from "@/lib/studio-character-style-conversion";
import { isolatedCertificationAllowed, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { fetchStudioBlob } from "@/lib/vercel-blob-config";
import { isBlobStorageUrl } from "@/lib/studio-media-classification";
import { billProviderAction } from "@/server/studio-account/bill-provider-action";
import { generateImageBuffersFromPrompt } from "@/server/studio/studio-image-generation-core";
import { uploadStudioAssetReferenceBuffers } from "@/server/studio/studio-asset-reference-blob";
import { createStudioCharacter, getStudioCharacterByIdForViewer, updateStudioCharacter } from "@/server/studio/studio-character-service";
import { ensureIsolatedCertificationWallet } from "@/server/studio/isolated-cert-wallet";
import type { SessionUser } from "@/server/auth/session";

async function portraitDataUrl(referenceImageUrl: string | null | undefined): Promise<string | null> {
  const stored = referenceImageUrl?.trim() ?? "";
  if (!stored) return null;
  if (stored.startsWith("data:image/")) return stored;
  if (stored.startsWith("https://") && isBlobStorageUrl(stored)) {
    const upstream = await fetchStudioBlob(stored);
    if (!upstream.ok) return null;
    const bytes = Buffer.from(await upstream.arrayBuffer());
    const mime = upstream.headers.get("content-type") || "image/png";
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }
  return null;
}

function conversionPrompt(name: string, clothing: string, accessories: string): string {
  return [
    `Photorealistic human portrait of the same character ${name}.`,
    "Keep adult human proportions, the same face identity, hair and expression.",
    clothing ? `Keep this clothing: ${clothing}.` : "Keep the canonical clothing.",
    accessories ? `Keep these accessories: ${accessories}.` : "",
    "No extra people, no invented logos, no clothing text.",
  ].filter(Boolean).join(" ");
}

export async function prepareInheritedStyleVariant(input: {
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null };
  characterId: string;
  message: string;
  toStyle?: CharacterStyleTarget | null;
  confirmed?: boolean;
}): Promise<
  | {
    ok: true;
    reused: boolean;
    originalId: string;
    variantId: string;
    variantName: string;
    paidGenerationStarted: boolean;
    portraitConverted: boolean;
    providerCalls: number;
    hcConsumed: number;
    previewUrl: string | null;
  }
  | { ok: false; code: string }
> {
  const original = await getStudioCharacterByIdForViewer(input.characterId, input.viewer);
  if (!original) return { ok: false, code: "CHARACTER_NOT_FOUND" };
  const requestedNames = styleConversionRequestedCanonicalNames(input.message);
  const originalCanonical = officialCanonicalCharacterName(original.name);
  if (requestedNames.length && originalCanonical && !requestedNames.includes(originalCanonical)) {
    return { ok: false, code: "CONVERSION_NOT_REQUESTED" };
  }
  const plan = planCharacterStyleConversion({
    message: input.message,
    characterName: original.name,
    allowProtectedVariant: isHomeCheffOwnerEmail(input.viewer.email) || original.ownerId === input.viewer.id,
  });
  if (!plan.requested) return { ok: false, code: "CONVERSION_NOT_REQUESTED" };
  const variantName = variantRecordName(original.name, input.toStyle ?? plan.toStyle);
  const owned = await prisma.studioCharacter.findMany({
    where: { ownerId: input.viewer.id },
    select: { id: true, name: true, referenceImageUrl: true, referenceStorageKey: true, description: true, visualKeywords: true },
    take: 80,
  });
  const targetStyle = input.toStyle ?? plan.toStyle;
  const existing = owned.find((row) => row.name === variantName)
    ?? (targetStyle === "photoreal-human" ? findOwnedRealisticVariant(owned, { id: original.id, name: original.name }) : null);
  let variantId = existing?.id ?? "";
  let reused = Boolean(existing);
  if (!existing) {
    const locked = inheritCharacterLocks(
      {
        id: original.id,
        name: original.name,
        defaultClothing: original.defaultClothing,
        defaultAccessories: original.defaultAccessories,
        appearanceMemory: original.appearanceMemory,
        continuityNotes: original.continuityNotes,
        identityStrength: original.identityStrength,
        voiceLock: original.voiceLock,
        voiceProfile: original.voiceProfile,
        referenceImageUrl: original.referenceImageUrl,
      },
      {
        id: "pending-variant",
        name: variantName,
        defaultClothing: "",
        defaultAccessories: "",
        appearanceMemory: "",
        continuityNotes: "",
        identityStrength: "",
        voiceLock: false,
        voiceProfile: original.voiceProfile,
        referenceImageUrl: original.referenceImageUrl,
      },
    );
    const created = await createStudioCharacter(input.viewer.id, {
      name: variantName,
      role: original.role,
      description: `Stijlvariant van ${original.name}. Het oorspronkelijke personage blijft staan. De portretconversie wacht op betaalde goedkeuring.`,
      personality: original.personality,
      referenceImageUrl: original.referenceImageUrl,
      referenceStorageKey: original.referenceStorageKey || `variant-lock:${original.id}`,
      appearanceMemory: locked.appearanceMemory ?? "",
      continuityNotes: locked.continuityNotes ?? "",
      defaultClothing: locked.defaultClothing ?? "",
      defaultAccessories: locked.defaultAccessories ?? "",
      visualKeywords: stampParentCharacterId(original.visualKeywords, original.id),
      identityStrength: locked.identityStrength ?? "strong",
      voiceEnabled: original.voiceEnabled,
      voiceLanguage: original.voiceLanguage,
      voiceProvider: original.voiceProvider,
      voiceProfile: locked.voiceProfile ?? original.voiceProfile,
      voiceLock: locked.voiceLock === true,
    });
    if ("error" in created) return { ok: false, code: created.error.code };
    variantId = created.character.id;
    reused = false;
  }

  const current = await prisma.studioCharacter.findFirst({
    where: { id: variantId, ownerId: input.viewer.id },
    select: { id: true, name: true, referenceImageUrl: true, referenceStorageKey: true, defaultClothing: true, defaultAccessories: true, description: true },
  });
  if (!current) return { ok: false, code: "CHARACTER_NOT_FOUND" };
  const pendingPortrait = styleVariantPortraitPending({
    variantStorageKey: current.referenceStorageKey,
    variantImageUrl: current.referenceImageUrl,
    originalStorageKey: original.referenceStorageKey,
    originalImageUrl: original.referenceImageUrl,
    description: current.description,
  });
  const alreadyConverted = Boolean(
    current.referenceImageUrl
    && !pendingPortrait
    && (characterPortraitConverted(current.description) || current.referenceStorageKey !== original.referenceStorageKey),
  );
  if (alreadyConverted || input.confirmed !== true) {
    return {
      ok: true,
      reused: reused || alreadyConverted,
      originalId: original.id,
      variantId: current.id,
      variantName: current.name,
      paidGenerationStarted: false,
      portraitConverted: alreadyConverted,
      providerCalls: 0,
      hcConsumed: 0,
      previewUrl: `/api/studio/characters/${current.id}/media?kind=portrait`,
    };
  }

  if (isolatedCertificationAllowed(input.viewer.email) && !isolatedCertificationPaidAllowed(input.viewer.email)) {
    return { ok: false, code: "CERT_APPROVAL_REQUIRED" };
  }
  if (isolatedCertificationPaidAllowed(input.viewer.email)) {
    await ensureIsolatedCertificationWallet({ userId: input.viewer.id, email: input.viewer.email });
  }

  const source = await portraitDataUrl(original.referenceImageUrl);
  if (!source) return { ok: false, code: "REFERENCE_UNREADABLE" };

  const billed = await billProviderAction({
    user: { id: input.viewer.id, email: input.viewer.email ?? "", role: input.viewer.role },
    actionType: "image_edit",
    confirmed: true,
    storage: { kind: "none" },
    execute: async () => {
      const generated = await generateImageBuffersFromPrompt({
        prompt: conversionPrompt(original.name, current.defaultClothing ?? "", current.defaultAccessories ?? ""),
        correlationId: randomUUID(),
        ownerId: input.viewer.id,
        sourceImageUrl: source,
      });
      return uploadStudioAssetReferenceBuffers({
        ownerId: input.viewer.id,
        kind: "character",
        generationId: randomUUID().replace(/-/g, "").slice(0, 24),
        imageBuffer: generated.imageBuffer,
        thumbnailBuffer: generated.thumbnailBuffer,
        imageContentType: generated.contentType,
        thumbContentType: generated.contentType,
      });
    },
    isFailure: (result) => !result.referenceImageUrl,
  });
  if ("blocked" in billed) {
    const body = await billed.blocked.json().catch(() => ({ code: "BILLING_BLOCKED" })) as { code?: string };
    return { ok: false, code: body.code ?? "BILLING_BLOCKED" };
  }

  const updated = await updateStudioCharacter(current.id, input.viewer, {
    referenceImageUrl: billed.result.referenceImageUrl,
    referenceStorageKey: billed.result.referenceStorageKey,
    description: `Fotorealistische stijlvariant van ${original.name}. Het oorspronkelijke personage blijft staan.`,
  });
  if ("error" in updated) return { ok: false, code: updated.error.code };

  return {
    ok: true,
    reused: false,
    originalId: original.id,
    variantId: current.id,
    variantName: current.name,
    paidGenerationStarted: true,
    portraitConverted: true,
    providerCalls: 1,
    hcConsumed: billed.billing.estimatedCredits,
    previewUrl: `/api/studio/characters/${current.id}/media?kind=portrait`,
  };
}
