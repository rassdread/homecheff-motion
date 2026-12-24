/**
 * Permanent character identity stays separate from clothing, accessories,
 * scene properties and temporary actions.
 * Library references may show workwear; identity-only use must not copy that clothing.
 */

export const PERMANENT_IDENTITY_KEYS = [
  "face",
  "skin",
  "hair",
  "body",
  "height",
  "relativeHeight",
  "anatomy",
  "animationStyle",
  "voice",
  "personality",
] as const;

export type PermanentIdentityKey = (typeof PERMANENT_IDENTITY_KEYS)[number];

export type WardrobeCategory =
  | "standard"
  | "leisure"
  | "work"
  | "winter"
  | "summer"
  | "festive"
  | "formal"
  | "custom"
  | "approved";

export type PermanentIdentity = {
  characterName: string;
  face: string;
  skin: string;
  hair: string;
  body: string;
  height: string;
  relativeHeight: number;
  anatomy: string;
  animationStyle: string;
  voice: string;
  personality: string;
};

export type WardrobeOutfit = {
  id: string;
  category: WardrobeCategory;
  garments: string;
  accessories: string[];
  forbiddenAccessories: string[];
  allowedLogos: string[];
  forbiddenLogos: string[];
  branded: boolean;
  approved: boolean;
};

export type CharacterWardrobe = {
  identity: PermanentIdentity;
  outfits: WardrobeOutfit[];
  defaultOutfitId: string;
};

export type SceneBoundProperty = {
  location?: string | null;
  lighting?: string | null;
  heldObjects?: string[];
};

export type TemporaryAction = {
  eating?: boolean;
  speaking?: boolean;
  entering?: boolean;
};

const NO_LOGOS = ["HomeCheff", "CHEFF", "DESIGNER", "invented brand", "random emblem", "clothing text"];

function outfit(partial: WardrobeOutfit): WardrobeOutfit {
  return partial;
}

export function homecheffDigitalWardrobe(): CharacterWardrobe[] {
  return [
    {
      identity: {
        characterName: "Sergio",
        face: "approved adult Sergio face",
        skin: "approved Sergio skin tone",
        hair: "short dark hair",
        body: "approved adult Sergio build",
        height: "adult series height",
        relativeHeight: 1.02,
        anatomy: "adult head-to-body ratio and full-length legs",
        animationStyle: "established HomeCheff stylized 3D series look",
        voice: "Sergio",
        personality: "dry Rotterdam presence",
      },
      defaultOutfitId: "sergio-standard",
      outfits: [
        outfit({ id: "sergio-standard", category: "standard", garments: "dark polo, grey jeans, dark sneakers", accessories: [], forbiddenAccessories: ["chef hat", "apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: true }),
        outfit({ id: "sergio-leisure", category: "leisure", garments: "dark polo, grey jeans, dark sneakers", accessories: [], forbiddenAccessories: ["chef hat", "apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: true }),
        outfit({ id: "sergio-work", category: "work", garments: "neat dark shirt, dark trousers, no chef hat, no apron", accessories: [], forbiddenAccessories: ["chef hat", "apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "sergio-winter-christmas", category: "winter", garments: "dark-blue half-zip sweater, white shirt visible at the collar, dark jeans, neat white sneakers", accessories: [], forbiddenAccessories: ["polo from earlier episodes", "chef hat", "apron", "powdered sugar"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "sergio-summer", category: "summer", garments: "light shirt, dark jeans, white sneakers", accessories: [], forbiddenAccessories: ["chef hat", "apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "sergio-festive", category: "festive", garments: "dark-blue half-zip sweater, white shirt visible at the collar, dark jeans, neat white sneakers", accessories: [], forbiddenAccessories: ["chef hat", "apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "sergio-formal", category: "formal", garments: "dark jacket, white shirt, dark trousers, neat shoes", accessories: [], forbiddenAccessories: ["chef hat", "apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
      ],
    },
    {
      identity: {
        characterName: "Rasta",
        face: "approved Rasta face",
        skin: "approved Rasta skin tone",
        hair: "recognizable dreadlocks, no hair accessories",
        body: "approved Rasta proportions",
        height: "adult series height",
        relativeHeight: 1,
        anatomy: "adult head-to-body ratio and full-length legs",
        animationStyle: "established HomeCheff stylized 3D series look",
        voice: "Denzel - Jamaican, Raspy, and Deep",
        personality: "dry and relaxed",
      },
      defaultOutfitId: "rasta-standard",
      outfits: [
        outfit({ id: "rasta-standard", category: "standard", garments: "olive-green shirt, white tee, dark jeans, white sneakers", accessories: [], forbiddenAccessories: ["hair accessories", "jacket emblem"], allowedLogos: [], forbiddenLogos: [...NO_LOGOS, "chef-hat emblem"], branded: false, approved: true }),
        outfit({ id: "rasta-leisure", category: "leisure", garments: "olive-green shirt, white tee, dark jeans, white sneakers", accessories: [], forbiddenAccessories: ["hair accessories", "jacket emblem"], allowedLogos: [], forbiddenLogos: [...NO_LOGOS, "chef-hat emblem"], branded: false, approved: true }),
        outfit({ id: "rasta-work", category: "work", garments: "olive-green shirt, white tee, dark jeans, casual shoes", accessories: [], forbiddenAccessories: ["hair accessories"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "rasta-winter-christmas", category: "winter", garments: "dark-green knitted winter sweater, dark jeans, casual shoes", accessories: [], forbiddenAccessories: ["hair accessories", "jacket with emblem", "olive overshirt"], allowedLogos: [], forbiddenLogos: [...NO_LOGOS, "chef-hat emblem"], branded: false, approved: false }),
        outfit({ id: "rasta-summer", category: "summer", garments: "light shirt, dark jeans, casual shoes", accessories: [], forbiddenAccessories: ["hair accessories"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "rasta-festive", category: "festive", garments: "dark-green knitted winter sweater, dark jeans, casual shoes", accessories: [], forbiddenAccessories: ["hair accessories", "jacket emblem"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "rasta-formal", category: "formal", garments: "dark neat shirt, dark trousers, casual neat shoes", accessories: [], forbiddenAccessories: ["hair accessories"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
      ],
    },
    {
      identity: {
        characterName: "DESIGNER",
        face: "approved DESIGNER face",
        skin: "approved DESIGNER skin tone",
        hair: "wavy brown hair, characteristic beret may stay",
        body: "approved DESIGNER proportions",
        height: "adult series height",
        relativeHeight: 0.96,
        anatomy: "adult head-to-body ratio and full-length legs",
        animationStyle: "established HomeCheff stylized 3D series look",
        voice: "Lucy",
        personality: "warm and spontaneous",
      },
      defaultOutfitId: "designer-standard",
      outfits: [
        outfit({ id: "designer-standard", category: "standard", garments: "navy beret, lilac blouse, navy trousers, heeled ankle boots", accessories: [], forbiddenAccessories: ["work apron", "paint palette"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: true }),
        outfit({ id: "designer-leisure", category: "leisure", garments: "navy beret, lilac blouse, navy trousers, heeled ankle boots", accessories: [], forbiddenAccessories: ["work apron", "paint palette"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: true }),
        outfit({ id: "designer-work", category: "work", garments: "navy beret, navy work shirt, navy apron, dark trousers, black work shoes", accessories: ["paint palette", "paint brush"], forbiddenAccessories: [], allowedLogos: ["HomeCheff DESIGNER"], forbiddenLogos: ["invented brand"], branded: true, approved: true }),
        outfit({ id: "designer-winter-christmas", category: "winter", garments: "navy beret, burgundy knitted sweater, dark neat trousers, elegant ankle boots", accessories: [], forbiddenAccessories: ["work apron", "paint palette", "paint brush", "work tools", "profession label"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "designer-summer", category: "summer", garments: "navy beret, light blouse, neat trousers, elegant shoes", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "designer-festive", category: "festive", garments: "navy beret, burgundy knitted winter sweater, dark neat trousers, elegant ankle boots", accessories: [], forbiddenAccessories: ["work apron", "paint palette"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "designer-formal", category: "formal", garments: "navy beret, formal blouse, neat trousers, elegant shoes", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
      ],
    },
    {
      identity: {
        characterName: "CHEFF",
        face: "approved CHEFF face with full cheeks",
        skin: "approved CHEFF skin tone",
        hair: "recognizable white chef hat is part of identity",
        body: "approved CHEFF proportions",
        height: "adult series height",
        relativeHeight: 0.92,
        anatomy: "adult mascot proportions, not a toy body",
        animationStyle: "established HomeCheff stylized 3D series look",
        voice: "none in episode 3",
        personality: "silent comic eater",
      },
      defaultOutfitId: "cheff-work",
      outfits: [
        outfit({ id: "cheff-work", category: "work", garments: "white chef hat, green apron, white shirt, green tie", accessories: [], forbiddenAccessories: [], allowedLogos: ["HomeCheff CHEFF", "CHEFF"], forbiddenLogos: ["CHEF", "invented brand"], branded: true, approved: true }),
        outfit({ id: "cheff-standard", category: "standard", garments: "white chef hat, white shirt, dark trousers", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "cheff-leisure", category: "leisure", garments: "white chef hat, cream knitted sweater, dark trousers", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "cheff-winter-christmas", category: "winter", garments: "recognizable white chef hat, cream knitted winter sweater, dark trousers", accessories: [], forbiddenAccessories: ["work apron", "CHEFF clothing text"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "cheff-summer", category: "summer", garments: "white chef hat, light shirt, dark trousers", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "cheff-festive", category: "festive", garments: "recognizable white chef hat, cream knitted winter sweater, dark trousers", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
        outfit({ id: "cheff-formal", category: "formal", garments: "white chef hat, neat dark jacket, dark trousers", accessories: [], forbiddenAccessories: ["work apron"], allowedLogos: [], forbiddenLogos: NO_LOGOS, branded: false, approved: false }),
      ],
    },
  ];
}

export function wardrobeFor(name: string, library = homecheffDigitalWardrobe()): CharacterWardrobe | null {
  const stripped = name.trim().replace(/\s+(realistisch|realistic|fotorealistisch|animated|animatie|cartoon|3d)$/i, "").trim();
  const folded = stripped.toLocaleLowerCase("nl");
  const canonical = folded === "cheff" || /(?:^|[\s\-–—])cheff$/.test(folded)
    ? "CHEFF"
    : folded === "designer" || /(?:^|[\s\-–—])designer$/.test(folded)
      ? "DESIGNER"
      : folded === "rasta" || folded === "rasta entrepreneur" || /(?:^|[\s\-–—])rasta(?:\s+entrepreneur)?$/.test(folded)
        ? "Rasta"
        : folded === "sergio" || /(?:^|[\s\-–—])sergio$/.test(folded)
          ? "Sergio"
          : stripped;
  return library.find((item) => item.identity.characterName.toLocaleLowerCase("nl") === canonical.toLocaleLowerCase("nl")) ?? null;
}

export function identityOnlyPrompt(identity: PermanentIdentity): string {
  return [
    `${identity.characterName} permanent identity only:`,
    `face ${identity.face}, skin ${identity.skin}, hair ${identity.hair},`,
    `body ${identity.body}, height ${identity.height}, relative height ${identity.relativeHeight},`,
    `anatomy ${identity.anatomy}, style ${identity.animationStyle}, personality ${identity.personality}.`,
    "Do not copy clothing, logos, aprons, palettes, brushes, badges or profession props from a library reference when only identity is needed.",
  ].join(" ");
}

export function identityLockHolds(before: PermanentIdentity, after: PermanentIdentity): boolean {
  return PERMANENT_IDENTITY_KEYS.every((key) => before[key] === after[key]);
}

export function clothingIndependentOfIdentity(identity: PermanentIdentity, outfitGarments: string): boolean {
  return Boolean(identity.face) && Boolean(outfitGarments) && !outfitGarments.includes(identity.face);
}

export function pickDistinctOutfits(input: {
  characterNames: string[];
  category: WardrobeCategory;
  previousOutfitIds?: Record<string, string>;
  reusePrevious?: boolean;
}): Array<{ characterName: string; outfit: WardrobeOutfit }> {
  const used = new Set<string>();
  return input.characterNames.map((name) => {
    const wardrobe = wardrobeFor(name);
    if (!wardrobe) throw new Error(`WARDROBE_MISSING_${name}`);
    const previous = input.previousOutfitIds?.[name];
    const reused = input.reusePrevious && previous ? wardrobe.outfits.find((item) => item.id === previous) : null;
    const preferred = reused
      ?? wardrobe.outfits.find((item) => item.category === input.category && !used.has(item.garments))
      ?? wardrobe.outfits.find((item) => item.id === wardrobe.defaultOutfitId)
      ?? wardrobe.outfits[0]!;
    used.add(preferred.garments);
    return { characterName: name, outfit: preferred };
  });
}

export function keepOutfitThroughFlashback(presentOutfitId: string, flashbackOutfitId: string): boolean {
  return presentOutfitId === flashbackOutfitId;
}

export function libraryReferenceLeaksClothing(referenceNote: string): boolean {
  return /apron|schort|palette|paint brush|HomeCheff DESIGNER|chef-hat emblem|workwear/i.test(referenceNote);
}

export function identityReferenceRouting(input: {
  needIdentity: boolean;
  needClothing: boolean;
  referenceContainsWorkwear: boolean;
}): { sendAsIdentityOnly: boolean; copyClothingFromReference: boolean } {
  if (input.needIdentity && !input.needClothing) {
    return { sendAsIdentityOnly: true, copyClothingFromReference: false };
  }
  return {
    sendAsIdentityOnly: input.needIdentity,
    copyClothingFromReference: input.needClothing && !input.referenceContainsWorkwear,
  };
}
