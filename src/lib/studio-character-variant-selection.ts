/**
 * Visual variant selection for live customer production.
 * Canonical identity stays on the parent. The selected variant keeps its own portrait.
 */

import { canonicalCharacterName, characterVariantKind } from "@/lib/studio-character-production-lock";

export type VariantLibraryCharacter = { id: string; name: string };

export type RequestedVisualStyle = "realistic" | "original" | "transformation" | "unspecified";

export type CharacterAppearancePlan = {
  canonicalName: string;
  canonicalCharacterId: string | null;
  activeVariantId: string | null;
  activeVariantName: string;
  desiredStyle: RequestedVisualStyle;
  startVariantId: string | null;
  endVariantId: string | null;
  transformation: boolean;
  approvedReferenceIds: string[];
  keep: string[];
  allowedChanges: string[];
};

function folded(value: string): string {
  return value.trim().toLocaleLowerCase("nl");
}

export function requestedVisualStyle(text: string): RequestedVisualStyle {
  const foldedText = folded(text);
  if (/transformeer|transformeren|transformatie|van mascotte naar|wordt fotorealist|mascottevorm/.test(foldedText)) return "transformation";
  if (/fotoreal|realistisch|realistic|echte mens|photoreal/.test(foldedText)) return "realistic";
  if (/mascotte|originele cheff|originele rasta|originele designer|3d-mascotte/.test(foldedText)) return "original";
  return "unspecified";
}

export function namedLibraryCharacters(text: string, characters: VariantLibraryCharacter[]): VariantLibraryCharacter[] {
  const foldedText = folded(text);
  return characters
    .filter((character) => foldedText.includes(folded(character.name)))
    .sort((left, right) => right.name.length - left.name.length)
    .filter((character, index, all) => !all.some((longer, longerIndex) => longerIndex < index && folded(longer.name).includes(folded(character.name))));
}

function variantsForCanonical(characters: VariantLibraryCharacter[], canonical: string): VariantLibraryCharacter[] {
  return characters.filter((character) => canonicalCharacterName(character.name) === canonical);
}

export function selectVisualCharacter(input: {
  text: string;
  library: VariantLibraryCharacter[];
  named?: VariantLibraryCharacter[];
  canonicalName?: string;
}): VariantLibraryCharacter | null {
  const named = input.named ?? namedLibraryCharacters(input.text, input.library);
  const style = requestedVisualStyle(input.text);
  const pool = input.canonicalName
    ? variantsForCanonical(input.library, input.canonicalName)
    : named.length
      ? named
      : input.library;
  if (!pool.length) return named[0] ?? null;
  if (style === "realistic") {
    return pool.find((character) => characterVariantKind(character.name) === "realistic")
      ?? named.find((character) => characterVariantKind(character.name) === "realistic")
      ?? pool[0]
      ?? null;
  }
  if (style === "original") {
    return pool.find((character) => characterVariantKind(character.name) === "original")
      ?? named.find((character) => characterVariantKind(character.name) === "original")
      ?? pool[0]
      ?? null;
  }
  const explicitVariant = named.find((character) => characterVariantKind(character.name) !== "original");
  if (explicitVariant) return explicitVariant;
  return named[0] ?? pool[0] ?? null;
}

export function selectSceneCharacters(input: {
  text: string;
  line: string;
  library: VariantLibraryCharacter[];
  endCard?: boolean;
}): VariantLibraryCharacter[] {
  const named = namedLibraryCharacters(input.text, input.library);
  const style = requestedVisualStyle(input.text);
  if (input.endCard) {
    if (style === "realistic") {
      const realistic = named
        .map((character) => selectVisualCharacter({ text: input.text, library: input.library, named, canonicalName: canonicalCharacterName(character.name) }))
        .filter((character): character is VariantLibraryCharacter => Boolean(character));
      const originals = named.filter((character) => characterVariantKind(character.name) === "original");
      return [...originals, ...realistic].filter((character, index, all) => all.findIndex((item) => item.id === character.id) === index);
    }
    return named;
  }
  if (style === "transformation") {
    const original = selectVisualCharacter({ text: `${input.text} mascotte`, library: input.library, named, canonicalName: named[0] ? canonicalCharacterName(named[0].name) : undefined });
    return original ? [original] : named.slice(0, 1);
  }
  const lead = selectVisualCharacter({ text: input.text, library: input.library, named });
  return lead ? [lead] : named.slice(0, 1);
}

export function planCharacterAppearances(input: {
  text: string;
  library: VariantLibraryCharacter[];
}): CharacterAppearancePlan[] {
  const named = namedLibraryCharacters(input.text, input.library);
  const style = requestedVisualStyle(input.text);
  const canonicals = [...new Set((named.length ? named : input.library).map((character) => canonicalCharacterName(character.name)))];
  return canonicals.map((canonical) => {
    const family = variantsForCanonical(input.library, canonical);
    const original = family.find((character) => characterVariantKind(character.name) === "original") ?? family[0] ?? null;
    const realistic = family.find((character) => characterVariantKind(character.name) === "realistic") ?? null;
    const active = selectVisualCharacter({ text: input.text, library: input.library, named, canonicalName: canonical }) ?? original;
    const transformation = style === "transformation";
    return {
      canonicalName: canonical,
      canonicalCharacterId: original?.id ?? null,
      activeVariantId: active?.id ?? null,
      activeVariantName: active?.name ?? canonical,
      desiredStyle: style,
      startVariantId: transformation ? original?.id ?? null : active?.id ?? null,
      endVariantId: transformation ? realistic?.id ?? active?.id ?? null : active?.id ?? null,
      transformation,
      approvedReferenceIds: [active?.id, original?.id].filter((id): id is string => Boolean(id)),
      keep: ["face identity", "clothing lock", "accessories", "voice lock"],
      allowedChanges: transformation ? ["visual style", "photoreal appearance"] : [],
    };
  });
}
