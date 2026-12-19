/**
 * One outfit stays on a character for a production.
 * A later scene keeps it unless the approved script asks for a change.
 */

export type GarmentOutfit = {
  id: string;
  name: string;
  top: string;
  trousers: string;
  shoes: string;
  color: string;
  material: string;
  pattern: string;
  trim: string;
  logos: string;
  accessories: string;
  hair: string;
  facialHair: string;
};

const FIELDS: Array<keyof GarmentOutfit> = [
  "top",
  "trousers",
  "shoes",
  "color",
  "material",
  "pattern",
  "trim",
  "logos",
  "accessories",
  "hair",
  "facialHair",
];

export function outfitPrompt(outfit: GarmentOutfit): string {
  return [
    `Keep this exact outfit for ${outfit.name} in every connected shot:`,
    `${outfit.top}; ${outfit.trousers}; ${outfit.shoes}.`,
    `Color and material: ${outfit.color}, ${outfit.material}.`,
    outfit.pattern ? `Pattern: ${outfit.pattern}.` : "",
    outfit.trim ? `Trim and stitching: ${outfit.trim}.` : "",
    `Logos: ${outfit.logos || "none"}.`,
    `Hair: ${outfit.hair}. Facial hair: ${outfit.facialHair}.`,
    outfit.accessories ? `Accessories: ${outfit.accessories}.` : "",
    "Do not change these clothes between shots unless the approved script asks for a costume change.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Structured fields can be compared automatically. A picture still needs a person to confirm the match. */
export function outfitDifferences(locked: GarmentOutfit, seen: Partial<GarmentOutfit>): string[] {
  return FIELDS.filter((field) => {
    const next = (seen[field] ?? "").trim().toLocaleLowerCase("nl");
    const previous = locked[field].trim().toLocaleLowerCase("nl");
    return next.length > 0 && next !== previous;
  });
}

export function outfitStays(input: { previousId: string; nextId: string; scriptedChange: boolean }): boolean {
  return input.scriptedChange || input.previousId === input.nextId;
}

export function selectOutfit(outfits: GarmentOutfit[], id: string): GarmentOutfit | null {
  return outfits.find((outfit) => outfit.id === id) ?? null;
}
