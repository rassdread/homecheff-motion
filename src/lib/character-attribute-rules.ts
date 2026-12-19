/**
 * Separates what belongs to a character from clothing, props and other people.
 * Names and comedy details stay in the caller's data. This file does not know them.
 */

export type TraitClass =
  | "permanent_identity"
  | "temporary_clothing"
  | "temporary_accessory"
  | "forbidden_accessory"
  | "scene_prop"
  | "other_character";

export type OwnedTrait = {
  ownerId: string;
  label: string;
  class: TraitClass;
};

export function traitBelongsToCharacter(trait: OwnedTrait, characterId: string): boolean {
  if (trait.ownerId !== characterId) return false;
  return trait.class === "permanent_identity" || trait.class === "temporary_clothing" || trait.class === "temporary_accessory";
}

function sameLabel(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

/** Labels seen on this character that belong to someone else, a prop, or a forbidden item. */
export function foreignTraits(input: {
  characterId: string;
  observedLabels: string[];
  traits: OwnedTrait[];
}): OwnedTrait[] {
  const found: OwnedTrait[] = [];
  for (const label of input.observedLabels) {
    const trait = input.traits.find((item) => sameLabel(item.label, label));
    if (!trait) continue;
    if (traitBelongsToCharacter(trait, input.characterId)) continue;
    found.push(trait);
  }
  return found;
}
