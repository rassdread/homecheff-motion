/**
 * Unpaid style-variant records.
 * The original character stays. Locks are copied. No provider call starts here.
 */

import { prisma } from "@/lib/prisma";
import { inheritCharacterLocks, stampParentCharacterId, variantRecordName } from "@/lib/studio-character-production-lock";
import { planCharacterStyleConversion, type CharacterStyleTarget } from "@/lib/studio-character-style-conversion";
import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { createStudioCharacter, getStudioCharacterByIdForViewer } from "@/server/studio/studio-character-service";
import type { SessionUser } from "@/server/auth/session";

export async function prepareInheritedStyleVariant(input: {
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null };
  characterId: string;
  message: string;
  toStyle?: CharacterStyleTarget | null;
}): Promise<
  | { ok: true; reused: boolean; originalId: string; variantId: string; variantName: string; paidGenerationStarted: false; providerCalls: 0 }
  | { ok: false; code: string }
> {
  const original = await getStudioCharacterByIdForViewer(input.characterId, input.viewer);
  if (!original) return { ok: false, code: "CHARACTER_NOT_FOUND" };
  const plan = planCharacterStyleConversion({
    message: input.message,
    characterName: original.name,
    allowProtectedVariant: isHomeCheffOwnerEmail(input.viewer.email) || original.ownerId === input.viewer.id,
  });
  if (!plan.requested) return { ok: false, code: "CONVERSION_NOT_REQUESTED" };
  const variantName = variantRecordName(original.name, input.toStyle ?? plan.toStyle);
  const existing = await prisma.studioCharacter.findFirst({
    where: { ownerId: input.viewer.id, name: variantName },
    select: { id: true, name: true },
  });
  if (existing) {
    return {
      ok: true,
      reused: true,
      originalId: original.id,
      variantId: existing.id,
      variantName: existing.name,
      paidGenerationStarted: false,
      providerCalls: 0,
    };
  }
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
  return {
    ok: true,
    reused: false,
    originalId: original.id,
    variantId: created.character.id,
    variantName: created.character.name,
    paidGenerationStarted: false,
    providerCalls: 0,
  };
}
