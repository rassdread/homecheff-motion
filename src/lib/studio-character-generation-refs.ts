import { parseCharacterReferencesBundle } from "@/lib/studio-character-canonical-references";
import type { CharacterSupportingReferenceRole } from "@/types/studio-character-canonical-references";

/**
 * References sent with a multi-character still.
 * The primary portrait stays the identity. An active supporting image is only
 * the trait in its label. A generated scene is never promoted to either role.
 */
export type CharacterGenerationReference = {
  url: string;
  entityId: string;
  name: string;
  role: "character" | CharacterSupportingReferenceRole;
  exactness: "MUST_PRESERVE" | "SHOULD_MATCH";
  binding: "identity" | "trait";
  label: string;
};

export type CharacterGenerationSource = {
  id: string;
  name: string;
  referenceImageUrl: string | null;
  referenceNotes?: string | null;
};

function httpUrl(value: string | null | undefined): string | null {
  const url = value?.trim() ?? "";
  if (!url) return null;
  if (url.startsWith("http") || url.startsWith("/api/studio/") || url.startsWith("/brand/") || url.startsWith("/studio/")) return url;
  return null;
}

export function characterGenerationReferences(input: {
  characters: CharacterGenerationSource[];
  blockedUrls?: string[];
}): CharacterGenerationReference[] {
  const blocked = new Set((input.blockedUrls ?? []).map((url) => url.trim()).filter(Boolean));
  const rows = input.characters
    .map((character) => {
      const primary = httpUrl(character.referenceImageUrl);
      const supporting = parseCharacterReferencesBundle(character.referenceNotes).bundle.supporting
        .filter((ref) => ref.status === "active")
        .map((ref) => ({ ref, url: httpUrl(ref.imageUrl) }))
        .filter((item): item is { ref: typeof item.ref; url: string } => Boolean(item.url));
      return { character, primary, supporting };
    })
    .filter((row) => row.primary && !blocked.has(row.primary))
    .sort((a, b) => {
      const trait = Number(b.supporting.length > 0) - Number(a.supporting.length > 0);
      if (trait !== 0) return trait;
      return a.character.id.localeCompare(b.character.id);
    });

  const references: CharacterGenerationReference[] = [];
  for (const row of rows) {
    references.push({
      url: row.primary as string,
      entityId: row.character.id,
      name: row.character.name,
      role: "character",
      exactness: "MUST_PRESERVE",
      binding: "identity",
      label: "primary",
    });
    for (const item of row.supporting) {
      if (blocked.has(item.url) || item.url === row.primary) continue;
      references.push({
        url: item.url,
        entityId: row.character.id,
        name: row.character.name,
        role: item.ref.role,
        exactness: "SHOULD_MATCH",
        binding: "trait",
        label: item.ref.label,
      });
    }
  }
  return references;
}

export function describeCharacterGenerationReferences(references: CharacterGenerationReference[]): string {
  return references
    .map((ref, index) => {
      const image = `Image ${index + 1} (${ref.name})`;
      if (ref.binding === "identity") {
        return `${image} is the approved identity. Keep this character's face, skin, age, body build and anatomical proportions, clothing, shoes and accessories from this image. Do not slim, widen, stretch or age the person between scenes.`;
      }
      if (ref.role === "body") {
        return `${image} locks the body build and the anatomical proportions. Do not slim, widen, stretch or age the person. Do not copy its background.`;
      }
      if (ref.role === "clothing" || ref.role === "outfit") {
        return `${image} locks the approved clothing only. Do not copy its face, body or background.`;
      }
      if (ref.role === "location") {
        return `${image} is the location only. Do not copy its people, clothes or gestures.`;
      }
      return `${image} is only the “${ref.label}” ${ref.role} trait. Apply that trait and do not copy clothing, accessories or the background from it.`;
    })
    .join(" ");
}
