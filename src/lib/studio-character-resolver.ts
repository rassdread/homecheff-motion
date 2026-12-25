/**
 * Central character resolver for every Studio production route.
 * Stable IDs win over names. Variants inherit the original lock.
 * Temporary scene changes never rewrite the stored character.
 */

import {
  buildCharacterProductionLock,
  canonicalCharacterName,
  characterLockPrompt,
  characterVariantKind,
  inheritCharacterLocks,
  inheritLocksFromNamedOriginals,
  parentCharacterIdFromRecord,
  type CharacterLockSource,
  type CharacterProductionLock,
} from "@/lib/studio-character-production-lock";

export { CHARACTER_RESOLVER_VERSION } from "@/lib/studio-release-compatibility";

export type CharacterChangeLayer = "identity" | "production-appearance" | "scene-temporary" | "customer-requested";

export type ResolvableCharacter = CharacterLockSource & {
  ownerId?: string | null;
  voiceLanguage?: string | null;
  voiceProvider?: string | null;
  updatedAt?: string | Date | null;
};

export type ResolvedProductionCharacter = {
  characterId: string;
  variantId: string | null;
  parentCharacterId: string | null;
  characterVersion: string;
  canonicalName: string;
  variant: CharacterProductionLock["variant"];
  lock: CharacterProductionLock;
  lockPrompt: string;
  referenceImageUrl: string | null;
  approvedReferenceUrls: string[];
  voiceLock: boolean;
  voiceProfile: string;
  voiceLanguage: string;
  voiceProvider: string;
  identityLayer: CharacterChangeLayer;
  productionAppearance: string;
  sceneTemporaryChange: string | null;
  customerRequestedChange: string | null;
};

export type CharacterResolveQuery = {
  id?: string | null;
  name?: string | null;
  preferredIds?: string[];
};

function folded(value: string | null | undefined): string {
  return value?.trim().toLocaleLowerCase("nl") ?? "";
}

export function resolveCharacterRecord<T extends ResolvableCharacter>(
  library: T[],
  query: CharacterResolveQuery,
): T | null {
  const inherited = inheritLocksFromNamedOriginals(library);
  if (query.id) {
    const byId = inherited.find((row) => row.id === query.id);
    if (byId) return byId;
  }
  for (const preferredId of query.preferredIds ?? []) {
    const preferred = inherited.find((row) => row.id === preferredId);
    if (preferred && (!query.name || folded(preferred.name) === folded(query.name) || (
      canonicalCharacterName(preferred.name) === canonicalCharacterName(query.name)
      && characterVariantKind(preferred.name) === characterVariantKind(query.name)
    ))) {
      return preferred;
    }
  }
  const name = query.name?.trim() ?? "";
  if (!name) return null;
  const exact = inherited.find((row) => folded(row.name) === folded(name));
  if (exact) return exact;
  const canonical = inherited.find((row) => canonicalCharacterName(row.name) === canonicalCharacterName(name) && characterVariantKind(row.name) === characterVariantKind(name));
  if (canonical) return canonical;
  const fallback = inherited.filter((row) => folded(row.name).includes(folded(name)) || folded(name).includes(folded(row.name)));
  return fallback.find((row) => characterVariantKind(row.name) === characterVariantKind(name)) ?? fallback[0] ?? null;
}

export function resolveProductionCharacter<T extends ResolvableCharacter>(input: {
  library: T[];
  query: CharacterResolveQuery;
  customerInstruction?: string | null;
  productionClothing?: string | null;
  sceneTemporaryChange?: string | null;
}): ResolvedProductionCharacter | null {
  const record = resolveCharacterRecord(input.library, input.query);
  if (!record) return null;
  const parentId = parentCharacterIdFromRecord(record);
  const parent = parentId ? input.library.find((row) => row.id === parentId) ?? null : null;
  const namedOriginal = input.library.find((row) => (
    row.id !== record.id
    && canonicalCharacterName(row.name) === canonicalCharacterName(record.name)
    && characterVariantKind(row.name) === "original"
  )) ?? null;
  const original = parent ?? namedOriginal;
  const source = original ? inheritCharacterLocks(original, record) : record;
  const lock = buildCharacterProductionLock({
    character: source,
    original,
    customerInstruction: input.customerInstruction,
  });
  const approvedReferenceUrls = [source.referenceImageUrl, original?.referenceImageUrl]
    .map((url) => url?.trim() ?? "")
    .filter((url, index, all) => url && all.indexOf(url) === index);
  const customerRequestedChange = input.customerInstruction?.trim() || null;
  return {
    characterId: original?.id ?? record.id,
    variantId: original && original.id !== record.id ? record.id : null,
    parentCharacterId: original && original.id !== record.id ? original.id : parentId,
    characterVersion: record.updatedAt ? String(record.updatedAt) : "stored-record",
    canonicalName: lock.canonicalName,
    variant: lock.variant,
    lock,
    lockPrompt: characterLockPrompt([lock]),
    referenceImageUrl: source.referenceImageUrl ?? original?.referenceImageUrl ?? null,
    approvedReferenceUrls,
    voiceLock: source.voiceLock === true,
    voiceProfile: source.voiceProfile?.trim() || "",
    voiceLanguage: source.voiceLanguage?.trim() || record.voiceLanguage?.trim() || "",
    voiceProvider: source.voiceProvider?.trim() || record.voiceProvider?.trim() || "",
    identityLayer: "identity",
    productionAppearance: input.productionClothing?.trim() || lock.storedClothing,
    sceneTemporaryChange: input.sceneTemporaryChange?.trim() || null,
    customerRequestedChange,
  };
}

export function resolveProductionCharacters<T extends ResolvableCharacter>(input: {
  library: T[];
  names: string[];
  ids?: string[];
  preferredIds?: string[];
  customerInstruction?: string | null;
}): ResolvedProductionCharacter[] {
  return input.names.map((name, index) => resolveProductionCharacter({
    library: input.library,
    query: { id: input.ids?.[index], name, preferredIds: input.preferredIds },
    customerInstruction: input.customerInstruction,
  })).filter((row): row is ResolvedProductionCharacter => Boolean(row));
}

export function productionLockPromptFromResolver(characters: ResolvedProductionCharacter[]): string {
  if (!characters.length) return characterLockPrompt([]);
  return characterLockPrompt(characters.map((character) => character.lock));
}

export function resolveShotCharacterIds<T extends ResolvableCharacter>(input: {
  library: T[];
  names: string[];
  preferredIds?: string[];
}): string[] {
  return input.names.map((name) => resolveCharacterRecord(input.library, { name, preferredIds: input.preferredIds })?.id ?? "");
}
