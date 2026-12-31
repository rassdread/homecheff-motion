/**
 * Visual variant selection for live customer production.
 * Canonical identity stays on the parent. The selected variant keeps its own portrait.
 */

import { canonicalCharacterName, characterVariantKind } from "@/lib/studio-character-production-lock";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";

export type VariantLibraryCharacter = { id: string; name: string; description?: string | null };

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

function sceneVisualStyle(text: string): RequestedVisualStyle {
  const foldedText = folded(text);
  const briefStyle = requestedVisualStyle(text);
  if (briefStyle === "transformation" && /\soriginele mascotte$|\smascotte$/.test(foldedText)) return "original";
  if (briefStyle === "transformation" && /\sfotorealistisch$/.test(foldedText)) return "realistic";
  return briefStyle;
}

function mentionedAsWord(text: string, token: string): boolean {
  const needle = folded(token);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "u").test(folded(text));
}

function characterMentioned(text: string, character: VariantLibraryCharacter): boolean {
  const foldedText = folded(text);
  if (foldedText.includes(folded(character.name))) return true;
  const canonical = canonicalCharacterName(character.name);
  if (mentionedAsWord(text, canonical)) return true;
  if (canonical === "Rasta" && mentionedAsWord(text, "rasta entrepreneur")) return true;
  return false;
}

export function namedLibraryCharacters(text: string, characters: VariantLibraryCharacter[]): VariantLibraryCharacter[] {
  return characters
    .filter((character) => characterMentioned(text, character))
    .sort((left, right) => right.name.length - left.name.length)
    .filter((character, index, all) => all.findIndex((item) => item.id === character.id) === index);
}

export function proposalCharactersFromLibrary(text: string, characters: VariantLibraryCharacter[]): VariantLibraryCharacter[] {
  const named = namedLibraryCharacters(text, characters);
  if (!named.length) return [];
  const style = requestedVisualStyle(text);
  if (style === "realistic" && /\bdesigner\b/i.test(text) && readCustomerIntent(text).perfumeCommercial) {
    return named.filter((character) => canonicalCharacterName(character.name) === "DESIGNER"
      && characterVariantKind(character.name) === "realistic"
      && !/wacht op betaalde goedkeuring/i.test(character.description ?? ""));
  }
  const canonicals = [...new Set(named.map((character) => canonicalCharacterName(character.name)))];
  const selected: VariantLibraryCharacter[] = [];
  for (const canonical of canonicals) {
    const family = named.filter((character) => canonicalCharacterName(character.name) === canonical);
    const original = family.find((character) => characterVariantKind(character.name) === "original") ?? family[0] ?? null;
    const realistic = family.find((character) => characterVariantKind(character.name) === "realistic") ?? null;
    if (style === "transformation") {
      if (original) selected.push(original);
      if (realistic && realistic.id !== original?.id) selected.push(realistic);
      continue;
    }
    const active = selectVisualCharacter({ text, library: characters, named, canonicalName: canonical }) ?? original;
    if (active) selected.push(active);
  }
  return selected.filter((character, index, all) => all.findIndex((item) => item.id === character.id) === index);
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
  const style = sceneVisualStyle(input.text);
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
  const explicitVariant = named.find((character) => characterVariantKind(character.name) !== "original" && folded(input.text).includes(folded(character.name)));
  if (explicitVariant) return explicitVariant;
  if (style === "transformation" || style === "unspecified") {
    return pool.find((character) => characterVariantKind(character.name) === "original")
      ?? named.find((character) => characterVariantKind(character.name) === "original")
      ?? named[0]
      ?? pool[0]
      ?? null;
  }
  return named[0] ?? pool[0] ?? null;
}

export function selectSceneCharacters(input: {
  text: string;
  line: string;
  library: VariantLibraryCharacter[];
  endCard?: boolean;
}): VariantLibraryCharacter[] {
  const named = namedLibraryCharacters(input.text, input.library);
  const style = sceneVisualStyle(input.text);
  const canonicals = [...new Set(named.map((character) => canonicalCharacterName(character.name)))];
  const chosenFor = (sceneStyle: RequestedVisualStyle) => canonicals
    .map((canonical) => selectVisualCharacter({
      text: sceneStyle === "realistic" ? `${input.text} fotorealistisch` : sceneStyle === "original" ? `${input.text} originele mascotte` : input.text,
      library: input.library,
      named,
      canonicalName: canonical,
    }))
    .filter((character): character is VariantLibraryCharacter => Boolean(character));
  if (input.endCard) {
    if (style === "realistic" || requestedVisualStyle(input.text) === "transformation") {
      const realistic = chosenFor("realistic");
      const originals = named.filter((character) => characterVariantKind(character.name) === "original");
      return [...originals, ...realistic].filter((character, index, all) => all.findIndex((item) => item.id === character.id) === index);
    }
    return named;
  }
  if (style === "transformation" || style === "original") {
    const originals = chosenFor("original");
    return originals.length ? originals : named.slice(0, 1);
  }
  if (style === "realistic" && canonicals.length > 1) {
    const realistic = chosenFor("realistic");
    return realistic.length ? realistic : named.slice(0, 1);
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
