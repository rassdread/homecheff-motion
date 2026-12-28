/**
 * Save one visually approved look as the canonical photorealistic variant.
 * Original mascots and earlier executions stay. This spends 0 HC.
 */

import { prisma } from "@/lib/prisma";
import { parseCharacterLooks, upsertCharacterLook } from "@/lib/studio-2-character";
import { planCharacterVariantTurn } from "@/lib/studio-character-identity-variants";
import { findOwnedRealisticVariant } from "@/lib/studio-character-production-lock";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { storedImageStorageKey, storedImageUrl } from "@/server/studio/studio-character-media-data";
import { updateStudioCharacter } from "@/server/studio/studio-character-service";
import { STUDIO_CHARACTER_APPEARANCE_MEMORY_MAX } from "@/lib/studio-character-validation";
import type { SessionUser } from "@/server/auth/session";

export async function approveCanonicalCharacterLook(input: {
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null };
  message: string;
  confirmed?: boolean;
}): Promise<
  | {
    ok: true;
    canonicalSaved: boolean;
    paidGenerationStarted: false;
    providerCalls: 0;
    hcConsumed: 0;
    previewUrl: string | null;
    lookId: string | null;
    identityId: string | null;
    realisticId: string | null;
    originalUnchanged: true;
    reply: string;
  }
  | { ok: false; code: string; paidGenerationStarted: false; providerCalls: 0; hcConsumed: 0 }
> {
  const message = input.message.trim();
  if (!message) return { ok: false, code: "MESSAGE_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const memory = await loadDirectorMemory(input.viewer.id);
  const turn = planCharacterVariantTurn({ message, characters: memory.characters });
  if (!turn.approveCanonical && !(turn.selected?.approval === "approved" && /goedgekeurd|canonieke/i.test(message))) {
    return { ok: false, code: "CANONICAL_APPROVAL_NOT_REQUESTED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (!turn.selected?.lookId || !turn.selected.characterId) {
    return { ok: false, code: "LOOK_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const identity = await prisma.studioCharacter.findFirst({
    where: { id: turn.selected.identityId, ownerId: input.viewer.id },
    select: { id: true, name: true, appearanceMemory: true, voiceProfile: true, referenceImageUrl: true },
  });
  if (!identity) return { ok: false, code: "CHARACTER_NOT_FOUND", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const storeId = turn.selected.characterId ?? identity.id;
  const store = storeId === identity.id
    ? identity
    : await prisma.studioCharacter.findFirst({
      where: { id: storeId, ownerId: input.viewer.id },
      select: { id: true, name: true, appearanceMemory: true, voiceProfile: true, referenceImageUrl: true },
    });
  if (!store) return { ok: false, code: "CHARACTER_NOT_FOUND", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const look = parseCharacterLooks(store.appearanceMemory ?? "").looks.find((item) => item.id === turn.selected?.lookId)
    ?? parseCharacterLooks(identity.appearanceMemory ?? "").looks.find((item) => item.id === turn.selected?.lookId);
  if (!look?.imageUrl) return { ok: false, code: "LOOK_NOT_FOUND", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const previewUrl = `/api/studio/characters/${store.id}/media?kind=look&refId=${look.id}`;
  if (input.confirmed !== true) {
    return {
      ok: true,
      canonicalSaved: look.status === "approved",
      paidGenerationStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
      previewUrl,
      lookId: look.id,
      identityId: identity.id,
      realisticId: null,
      originalUnchanged: true,
      reply: turn.replyNl,
    };
  }
  const imageUrl = await storedImageUrl(input.viewer.id, look.imageUrl);
  const storageKey = await storedImageStorageKey(input.viewer.id, look.imageUrl);
  if (!imageUrl || !storageKey) return { ok: false, code: "LOOK_UNREADABLE", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const owned = await prisma.studioCharacter.findMany({
    where: { ownerId: input.viewer.id },
    select: { id: true, name: true, description: true, visualKeywords: true, referenceImageUrl: true, appearanceMemory: true, defaultClothing: true, voiceProfile: true },
    take: 48,
  });
  const realistic = findOwnedRealisticVariant(owned, { id: identity.id, name: identity.name });
  if (!realistic) return { ok: false, code: "REALISTIC_VARIANT_MISSING", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  const approvedLook = {
    ...look,
    status: "approved" as const,
    isDefault: false,
    name: look.name.replace(/ ter beoordeling(?: [a-z0-9]+)?$/i, " goedgekeurd"),
  };
  const nextMemory = upsertCharacterLook(identity.appearanceMemory, approvedLook);
  if (nextMemory.length > STUDIO_CHARACTER_APPEARANCE_MEMORY_MAX) {
    return { ok: false, code: "MEMORY_FULL", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  let realisticMemory = realistic.appearanceMemory || [look.hair, look.clothing].filter(Boolean).join(". ") || "";
  if (parseCharacterLooks(realisticMemory).looks.some((item) => item.id === look.id)) {
    realisticMemory = upsertCharacterLook(realisticMemory, approvedLook);
  }
  if (realistic.referenceImageUrl && realistic.referenceImageUrl !== imageUrl) {
    const previousId = `${realistic.id}-previous`;
    const alreadyKept = parseCharacterLooks(realisticMemory).looks.some((item) => item.id === previousId || item.imageUrl === realistic.referenceImageUrl)
      || parseCharacterLooks(nextMemory).looks.some((item) => item.id === previousId || item.imageUrl === realistic.referenceImageUrl);
    if (!alreadyKept) {
      realisticMemory = upsertCharacterLook(realisticMemory, {
        id: previousId,
        name: `${realistic.name} eerdere uitvoering`,
        clothing: realistic.defaultClothing ?? "",
        hair: "",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: realistic.referenceImageUrl,
        style: "fotorealistisch",
        origin: "eerdere fotorealistische uitvoering",
        createdAt: new Date().toISOString(),
        sourceCharacterId: realistic.id,
      });
    }
  }
  if (realisticMemory.length > STUDIO_CHARACTER_APPEARANCE_MEMORY_MAX) {
    return { ok: false, code: "MEMORY_FULL", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const realisticUpdated = await updateStudioCharacter(realistic.id, input.viewer, {
    referenceImageUrl: imageUrl,
    referenceStorageKey: storageKey,
    defaultClothing: look.clothing || realistic.defaultClothing || "",
    appearanceMemory: realisticMemory,
    visualKeywords: `photorealistic [identity:parent:${identity.id}]`,
    voiceLock: true,
    voiceProfile: identity.voiceProfile || realistic.voiceProfile || undefined,
  });
  if ("error" in realisticUpdated) {
    return { ok: false, code: realisticUpdated.error.code, paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const identityUpdated = await updateStudioCharacter(identity.id, input.viewer, { appearanceMemory: nextMemory });
  if ("error" in identityUpdated) {
    return { ok: false, code: identityUpdated.error.code, paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  return {
    ok: true,
    canonicalSaved: true,
    paidGenerationStarted: false,
    providerCalls: 0,
    hcConsumed: 0,
    previewUrl,
    lookId: look.id,
    identityId: identity.id,
    realisticId: realistic.id,
    originalUnchanged: true,
    reply: "De goedgekeurde fotorealistische uitvoering is vastgelegd. Het originele mascotteportret en de eerdere uitvoeringen blijven staan.",
  };
}
