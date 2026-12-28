/**
 * Central character lock for every Studio production route.
 * Stored identity, clothing and voice stay on the existing character record.
 * A realistic or animated variant reuses the original lock; it does not invent a second system.
 */

import { clothingPrompt, selectOutfit, type ClothingChoice } from "@/lib/studio-live-clothing";
import { identityPromptForCharacter } from "@/lib/studio-live-clothing";
import { wardrobeFor } from "@/lib/studio-digital-wardrobe";

export type CharacterLockSource = {
  id: string;
  name: string;
  defaultClothing?: string | null;
  defaultAccessories?: string | null;
  appearanceMemory?: string | null;
  continuityNotes?: string | null;
  identityStrength?: string | null;
  voiceLock?: boolean | null;
  voiceProfile?: string | null;
  referenceImageUrl?: string | null;
  parentCharacterId?: string | null;
  visualKeywords?: string | null;
  referenceStorageKey?: string | null;
  referenceNotes?: string | null;
};

export const PARENT_IDENTITY_MARKER = "[identity:parent:";
export const VARIANT_LOCK_PREFIX = "variant-lock:";

export type CharacterProductionLock = {
  characterId: string;
  characterName: string;
  canonicalName: string;
  variant: "original" | "realistic" | "animated" | "other";
  identityPrompt: string;
  clothing: ClothingChoice | null;
  storedClothing: string;
  storedAccessories: string;
  appearanceMemory: string;
  voiceLock: boolean;
  voiceProfile: string;
  referenceImageUrl: string | null;
  providerNotes: string[];
};

export type ProviderReferenceSupport = {
  provider: "openai-image-edit" | "vidu-img2video" | "vidu-lipsync";
  receivesCharacterId: boolean;
  receivesReferenceImages: boolean;
  receivesClothingLock: boolean;
  inputFidelitySupported: boolean;
  note: string;
};

const VARIANT_SUFFIX = /\s+(realistisch|realistic|fotorealistisch|animated|animatie|cartoon|3d)$/i;
const OFFICIAL_CANONICAL_NAMES = new Set(["CHEFF", "DESIGNER", "Rasta", "Sergio"]);

/** Official mascots keep their short name, including series titles such as "HomeCheff - The Journey - CHEFF". */
export function officialCanonicalCharacterName(name: string): string | null {
  const stripped = name.trim().replace(VARIANT_SUFFIX, "").trim();
  const folded = stripped.toLocaleLowerCase("nl");
  if (folded === "cheff" || /(?:^|[\s\-–—])cheff$/.test(folded)) return "CHEFF";
  if (folded === "designer" || /(?:^|[\s\-–—])designer$/.test(folded)) return "DESIGNER";
  if (folded === "rasta" || folded === "rasta entrepreneur" || /(?:^|[\s\-–—])rasta(?:\s+entrepreneur)?$/.test(folded)) return "Rasta";
  if (folded === "sergio" || /(?:^|[\s\-–—])sergio$/.test(folded)) return "Sergio";
  return null;
}

export function canonicalCharacterName(name: string): string {
  const trimmed = name.trim();
  const stripped = trimmed.replace(VARIANT_SUFFIX, "").trim();
  return officialCanonicalCharacterName(trimmed) ?? (stripped || trimmed);
}

const STYLE_CONVERSION_REQUEST = /realistische versie|fotorealistische versie|fotorealistische variant|realistische variant|fotorealistische varianten|realistische varianten|animatieversie|cartoonversie|3d-versie|menselijke variant|mascotteversie/i;

/** Latest customer sentence that asks for a style variant. Earlier film lines stay out of the target list. */
export function latestStyleConversionRequest(message: string): string {
  const parts = message.split(/\n+/).map((part) => part.trim()).filter(Boolean);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    if (STYLE_CONVERSION_REQUEST.test(parts[index] ?? "")) return parts[index] ?? "";
  }
  return message.trim();
}

/** Canonical names asked for conversion. Reuse lines such as "Hergebruik CHEFF Realistisch" stay excluded. */
export function styleConversionRequestedCanonicalNames(message: string): string[] {
  const conversionText = latestStyleConversionRequest(message)
    .toLocaleLowerCase("nl")
    .replace(/hergebruik[^.!?\n]*/g, " ");
  const names: string[] = [];
  if (/\bdesigner\b/.test(conversionText)) names.push("DESIGNER");
  if (/\brasta\b/.test(conversionText)) names.push("Rasta");
  if (/\bcheff\b/.test(conversionText)) names.push("CHEFF");
  if (/\bsergio\b/.test(conversionText)) names.push("Sergio");
  return names;
}

export function styleConversionTargets<T extends { id: string; name: string }>(message: string, characters: T[]): T[] {
  const requested = styleConversionRequestedCanonicalNames(message);
  if (!requested.length) return [];
  return characters.filter((row) => {
    if (characterVariantKind(row.name) === "realistic") return false;
    const canonical = officialCanonicalCharacterName(row.name);
    return canonical != null && requested.includes(canonical);
  });
}

export function characterPortraitConverted(description: string | null | undefined): boolean {
  const text = description ?? "";
  return /(fotorealistische|realistische|realistic|photoreal(?:istic)?)\s+(stijl)?variant/i.test(text)
    && !/wacht op betaalde goedkeuring/i.test(text);
}

export type RealisticVariantLookupRow = {
  id: string;
  name: string;
  description?: string | null;
  visualKeywords?: string | null;
  parentCharacterId?: string | null;
  referenceStorageKey?: string | null;
  portraitConverted?: boolean;
};

/** Find an existing realistic variant for this owner before any new portrait is generated. */
export function findOwnedRealisticVariant<T extends RealisticVariantLookupRow>(
  rows: T[],
  original: { id: string; name: string },
): T | null {
  const canonical = officialCanonicalCharacterName(original.name) ?? canonicalCharacterName(original.name);
  const matches = rows.filter((row) => {
    if (!row.id || row.id === original.id) return false;
    if (characterVariantKind(row.name) !== "realistic") return false;
    const parentId = parentCharacterIdFromRecord(row);
    if (parentId && original.id && parentId === original.id) return true;
    const rowCanonical = officialCanonicalCharacterName(row.name) ?? canonicalCharacterName(row.name);
    return Boolean(canonical) && rowCanonical === canonical;
  });
  return matches.find((row) => row.portraitConverted === true || characterPortraitConverted(row.description))
    ?? matches[0]
    ?? null;
}

export function ownedRealisticVariantReady(row: RealisticVariantLookupRow | null | undefined): boolean {
  if (!row) return false;
  if (/wacht op betaalde goedkeuring/i.test(row.description ?? "")) return false;
  return row.portraitConverted === true || characterPortraitConverted(row.description);
}

export function styleVariantPortraitPending(input: {
  variantStorageKey?: string | null;
  variantImageUrl?: string | null;
  originalStorageKey?: string | null;
  originalImageUrl?: string | null;
  description?: string | null;
}): boolean {
  if (characterPortraitConverted(input.description)) return false;
  if (/wacht op betaalde goedkeuring/i.test(input.description ?? "")) return true;
  const variantKey = input.variantStorageKey?.trim() ?? "";
  const originalKey = input.originalStorageKey?.trim() ?? "";
  if (variantKey && originalKey && variantKey === originalKey) return true;
  const variantUrl = input.variantImageUrl?.trim() ?? "";
  const originalUrl = input.originalImageUrl?.trim() ?? "";
  if (variantUrl && originalUrl && variantUrl === originalUrl) return true;
  return variantKey.startsWith(VARIANT_LOCK_PREFIX);
}

export function characterVariantKind(name: string): CharacterProductionLock["variant"] {
  const folded = name.toLocaleLowerCase("nl");
  if (/realistisch|realistic|fotorealist/.test(folded)) return "realistic";
  if (/animatie|animated|cartoon|3d/.test(folded)) return "animated";
  const canonical = canonicalCharacterName(name);
  if (OFFICIAL_CANONICAL_NAMES.has(canonical) || canonical === name.trim()) return "original";
  return "other";
}

export function parentCharacterIdFromRecord(row: Pick<CharacterLockSource, "parentCharacterId" | "visualKeywords" | "referenceStorageKey">): string | null {
  const explicit = row.parentCharacterId?.trim() ?? "";
  if (explicit) return explicit;
  const keywords = row.visualKeywords ?? "";
  const marker = keywords.match(/\[identity:parent:([a-z0-9]+)\]/i);
  if (marker?.[1]) return marker[1];
  const storage = row.referenceStorageKey?.trim() ?? "";
  if (storage.startsWith(VARIANT_LOCK_PREFIX)) {
    const parentId = storage.slice(VARIANT_LOCK_PREFIX.length).trim();
    return parentId || null;
  }
  return null;
}

export function stampParentCharacterId(visualKeywords: string | null | undefined, parentId: string): string {
  const current = visualKeywords?.trim() ?? "";
  const token = `${PARENT_IDENTITY_MARKER}${parentId}]`;
  if (current.includes(token)) return current;
  return current ? `${current} ${token}` : token;
}

export function inheritLocksFromNamedOriginals<T extends CharacterLockSource>(rows: T[]): T[] {
  return rows.map((row) => {
    const parentId = parentCharacterIdFromRecord(row);
    const original = (parentId ? rows.find((item) => item.id === parentId && item.id !== row.id) : null)
      ?? rows.find((item) => item.id !== row.id && canonicalCharacterName(item.name) === canonicalCharacterName(row.name) && characterVariantKind(item.name) === "original");
    return original ? inheritCharacterLocks(original, row) : row;
  });
}

export function ensureCharacterLockOnPrompt(prompt: string, lockPrompt: string): string {
  const lock = lockPrompt.trim();
  if (!lock) return prompt;
  if (prompt.includes("Keep the same face, body, hair, clothing and accessories")) return prompt;
  return `${prompt.trim()}\n\n${lock}`.trim();
}

export function productionLockPromptForCharacters(
  characters: CharacterLockSource[],
  customerInstruction?: string | null,
): string {
  return characterLockPrompt(characters.map((character) => buildCharacterProductionLock({
    character,
    customerInstruction,
  })));
}

export function variantRecordName(originalName: string, toStyle: "photoreal-human" | "stylized-animation" | "stylized-3d" | "cartoon" | null): string {
  const canonical = canonicalCharacterName(originalName);
  if (toStyle === "photoreal-human") return `${canonical} Realistisch`;
  if (toStyle === "stylized-3d") return `${canonical} 3D`;
  if (toStyle === "cartoon") return `${canonical} Cartoon`;
  return `${canonical} Animatie`;
}

export function inheritCharacterLocks<T extends CharacterLockSource>(original: T, variant: T): T {
  return {
    ...variant,
    defaultClothing: variant.defaultClothing?.trim() || original.defaultClothing || "",
    defaultAccessories: variant.defaultAccessories?.trim() || original.defaultAccessories || "",
    appearanceMemory: variant.appearanceMemory?.trim() || original.appearanceMemory || "",
    continuityNotes: variant.continuityNotes?.trim() || original.continuityNotes || "",
    identityStrength: variant.identityStrength?.trim() || original.identityStrength || "strong",
    voiceLock: variant.voiceLock === true || original.voiceLock === true,
    voiceProfile: variant.voiceProfile?.trim() || original.voiceProfile || "",
  };
}

export function buildCharacterProductionLock(input: {
  character: CharacterLockSource;
  original?: CharacterLockSource | null;
  customerInstruction?: string | null;
  previousOutfitId?: string | null;
  location?: string | null;
}): CharacterProductionLock {
  const source = input.original ? inheritCharacterLocks(input.original, input.character) : input.character;
  const canonicalName = canonicalCharacterName(source.name);
  const clothing = selectOutfit(canonicalName, {
    location: input.location,
    occasion: input.customerInstruction,
    activity: input.customerInstruction,
    customerInstruction: input.customerInstruction,
    previousOutfitId: input.previousOutfitId,
  });
  const wardrobe = wardrobeFor(canonicalName);
  const providerNotes = [
    "OpenAI image edit receives the portrait bytes and the lock prompt. gpt-image-2 does not receive input_fidelity.",
    "Vidu img2video receives only the generated plate. Clothing drift on the plate cannot be repaired by the motion model.",
    "Vidu lipsync receives the plate face crop, not a separate wardrobe lock.",
  ];
  if (!source.referenceImageUrl) providerNotes.push("No portrait URL is stored, so identity cannot reach the provider.");
  return {
    characterId: source.id,
    characterName: source.name,
    canonicalName,
    variant: characterVariantKind(source.name),
    identityPrompt: [
      identityPromptForCharacter(canonicalName),
      source.appearanceMemory?.trim() ? `Stored appearance: ${source.appearanceMemory.trim()}.` : "",
      wardrobe?.identity.hair ? `Keep hair and headwear: ${wardrobe.identity.hair}.` : "",
      "Keep the same face, body, hair, clothing and accessories unless the customer asked for a change.",
    ].filter(Boolean).join(" "),
    clothing,
    storedClothing: source.defaultClothing?.trim() || clothing?.garments || "",
    storedAccessories: source.defaultAccessories?.trim() || (clothing?.accessories.join(", ") ?? ""),
    appearanceMemory: source.appearanceMemory?.trim() || "",
    voiceLock: source.voiceLock === true,
    voiceProfile: source.voiceProfile?.trim() || "",
    referenceImageUrl: source.referenceImageUrl ?? null,
    providerNotes,
  };
}

export function characterLockPrompt(locks: CharacterProductionLock[]): string {
  if (!locks.length) {
    return "Keep approved identity. Do not invent a different person, outfit or logo.";
  }
  return locks.map((lock) => {
    const clothing = lock.clothing
      ? clothingPrompt([lock.clothing])
      : lock.storedClothing
        ? `${lock.characterName} wears ${lock.storedClothing}. Keep the same outfit in every scene.`
        : clothingPrompt([]);
    const accessories = lock.storedAccessories ? `Accessories: ${lock.storedAccessories}.` : "";
    return `${lock.identityPrompt} ${clothing} ${accessories}`.trim();
  }).join(" ");
}

export function providerReferenceSupport(): ProviderReferenceSupport[] {
  return [
    {
      provider: "openai-image-edit",
      receivesCharacterId: false,
      receivesReferenceImages: true,
      receivesClothingLock: true,
      inputFidelitySupported: false,
      note: "The live plate call sends portrait bytes plus the lock prompt. Character IDs stay internal. input_fidelity is not supported on gpt-image-2.",
    },
    {
      provider: "vidu-img2video",
      receivesCharacterId: false,
      receivesReferenceImages: false,
      receivesClothingLock: false,
      inputFidelitySupported: false,
      note: "Vidu Q3 Turbo img2video accepts one start image. Extra identity references are not supported on this call.",
    },
    {
      provider: "vidu-lipsync",
      receivesCharacterId: false,
      receivesReferenceImages: true,
      receivesClothingLock: false,
      inputFidelitySupported: false,
      note: "Lipsync may receive a face crop from the plate. Wardrobe is not a lipsync input.",
    },
  ];
}

export function readableReferenceUrl(url: string | null | undefined): boolean {
  const value = url?.trim() ?? "";
  return value.startsWith("http")
    || value.startsWith("/api/studio/")
    || value.startsWith("/brand/")
    || value.startsWith("/studio/");
}
