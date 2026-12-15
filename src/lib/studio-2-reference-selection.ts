/**
 * Chooses which saved photographs become real image inputs.
 * The canonical portrait is never dropped. Extra images stop at the model limit.
 */

import { characterGenerationReferences, type CharacterGenerationSource } from "@/lib/studio-character-generation-refs";

export type PreparationIntent = "close_up" | "full_body" | "product";

export type RankedReference = {
  characterId: string;
  semantic: "additional_character" | "face" | "body" | "hair" | "clothing" | "accessory" | "expression";
  url: string;
  label: string;
};

/** The creative route stops at four extra images. That number is an application choice. The official gpt-image-1 maximum was not re-checked in this phase. */
export const APPLICATION_ADDITIONAL_IMAGE_CAP = 4;

const ORDER: Record<PreparationIntent, RankedReference["semantic"][]> = {
  full_body: ["additional_character", "face", "clothing", "hair", "body", "accessory", "expression"],
  close_up: ["additional_character", "face", "hair", "accessory", "clothing", "expression", "body"],
  product: ["additional_character", "clothing", "face", "accessory", "hair", "body", "expression"],
};

function semanticOf(role: string, label: string): RankedReference["semantic"] | null {
  if (role === "face") return "face";
  if (role === "outfit") return "clothing";
  if (role === "expression") return "expression";
  if (role !== "style") return null;
  if (/kapsel|haar|hair|dread/i.test(label)) return "hair";
  if (/lichaam|body|postuur/i.test(label)) return "body";
  if (/accessoire|pin|bril|hoed|hat/i.test(label)) return "accessory";
  return "accessory";
}

export function rankCharacterReferences(input: {
  characters: CharacterGenerationSource[];
  intent?: PreparationIntent;
  maxAdditional?: number;
}): { primaryCharacterId: string | null; kept: RankedReference[]; omitted: RankedReference[] } {
  const intent = input.intent ?? "full_body";
  const limit = input.maxAdditional ?? APPLICATION_ADDITIONAL_IMAGE_CAP;
  const references = characterGenerationReferences({ characters: input.characters });
  const primaryId = input.characters[0]?.id ?? "";
  const primary = references.find((ref) => ref.binding === "identity" && ref.entityId === primaryId);
  const ranked: RankedReference[] = [];
  for (const ref of references) {
    if (ref.binding === "identity" && ref.entityId === primary?.entityId) continue;
    const semantic = ref.binding === "identity" ? "additional_character" : semanticOf(ref.role, ref.label);
    if (!semantic) continue;
    if (ref.url === primary?.url) continue;
    ranked.push({ characterId: ref.entityId, semantic, url: ref.url, label: ref.label });
  }
  const order = ORDER[intent];
  ranked.sort((a, b) => {
    const semantic = order.indexOf(a.semantic) - order.indexOf(b.semantic);
    if (semantic !== 0) return semantic;
    return Number(b.characterId === primaryId) - Number(a.characterId === primaryId) || a.characterId.localeCompare(b.characterId);
  });
  return {
    primaryCharacterId: primary?.entityId ?? null,
    kept: ranked.slice(0, limit),
    omitted: ranked.slice(limit),
  };
}
