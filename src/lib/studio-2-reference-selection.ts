/**
 * Chooses which saved photographs become real image inputs.
 * The canonical portrait is never dropped. Extra images stop at the model limit.
 */

import { characterGenerationReferences, type CharacterGenerationSource } from "@/lib/studio-character-generation-refs";

export type PreparationIntent = "close_up" | "full_body" | "product";

export type RankedReference = {
  characterId: string;
  semantic: "additional_character" | "face" | "body" | "hair" | "facial-hair" | "clothing" | "accessory" | "pose" | "expression" | "location";
  url: string;
  label: string;
};

/**
 * Customer scene preparation still sends at most four extra images.
 * Official image-edit docs checked on 2026-12-15 allow up to 16 images on current GPT Image models.
 * gpt-image-1 is documented as shut down on 2026-10-23. This phase does not switch models and does not raise the cap.
 */
export const APPLICATION_ADDITIONAL_IMAGE_CAP = 4;
export const OFFICIAL_GPT_IMAGE_EDIT_MAX_IMAGES = 16;

const ORDER: Record<PreparationIntent, RankedReference["semantic"][]> = {
  full_body: ["additional_character", "body", "face", "clothing", "hair", "facial-hair", "accessory", "pose", "expression", "location"],
  close_up: ["additional_character", "face", "body", "clothing", "hair", "facial-hair", "accessory", "pose", "expression", "location"],
  product: ["additional_character", "clothing", "face", "body", "accessory", "hair", "facial-hair", "pose", "expression", "location"],
};

function semanticOf(role: string, label: string): RankedReference["semantic"] | null {
  if (role === "face") return "face";
  if (role === "body") return "body";
  if (role === "hair") return "hair";
  if (role === "facial-hair") return "facial-hair";
  if (role === "clothing" || role === "outfit") return "clothing";
  if (role === "accessories") return "accessory";
  if (role === "pose") return "pose";
  if (role === "location") return "location";
  if (role === "expression") return "expression";
  if (role !== "style") return null;
  if (/kapsel|haar|hair|dread/i.test(label)) return "hair";
  if (/baard|snor|beard|moustache/i.test(label)) return "facial-hair";
  if (/lichaam|body|postuur|bouw/i.test(label)) return "body";
  if (/houding|pose/i.test(label)) return "pose";
  if (/locatie|tuin|location|place/i.test(label)) return "location";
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

export type AttachedEditImage = {
  url: string;
  semantic: RankedReference["semantic"] | "primary";
};

/**
 * The returned images are the provider payload.
 * A body or location reference that does not fit is missing, not silently dropped.
 * A portrait without a body image is a proposal, and nothing is stored as the body.
 */
export function attachEditImages(input: {
  primaryUrl: string | null;
  ranked: { kept: RankedReference[]; omitted: RankedReference[] };
  cap: number;
}): { primaryUrl: string | null; additional: AttachedEditImage[]; missing: string[]; proposedBody: boolean } {
  const primary = input.primaryUrl?.trim() || null;
  const pool = [...input.ranked.kept, ...input.ranked.omitted].filter((row) => row.url.trim().length > 0);
  const body = pool.find((row) => row.semantic === "body") ?? null;
  const location = pool.find((row) => row.semantic === "location") ?? null;
  const clothing = pool.find((row) => row.semantic === "clothing") ?? null;
  const rest = pool.filter((row) => row !== body && row !== location && row !== clothing);
  const additional: AttachedEditImage[] = [];
  for (const row of [body, location, clothing, ...rest]) {
    if (!row || row.url === primary) continue;
    if (additional.some((item) => item.url === row.url)) continue;
    if (additional.length >= input.cap) break;
    additional.push({ url: row.url, semantic: row.semantic });
  }
  const attached = new Set([primary, ...additional.map((item) => item.url)].filter(Boolean));
  const missing: string[] = [];
  if (body && !attached.has(body.url)) missing.push("body");
  if (location && !attached.has(location.url)) missing.push("location");
  if (clothing && !attached.has(clothing.url)) missing.push("clothing");
  return { primaryUrl: primary, additional, missing, proposedBody: body === null };
}
