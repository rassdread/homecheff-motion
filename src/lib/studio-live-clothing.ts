/**
 * Character clothing for live Studio productions.
 * Permanent identity stays separate from occasion clothing and accessories.
 * A profession does not automatically mean workwear.
 */

import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";
import { homecheffDigitalWardrobe, identityOnlyPrompt, wardrobeFor } from "@/lib/studio-digital-wardrobe";

export type OutfitOccasion = "work" | "leisure" | "visit" | "festive" | "winter";

export type CharacterOutfit = {
  id: string;
  occasion: OutfitOccasion;
  garments: string;
  allowedLogos: string[];
  forbiddenLogos: string[];
  accessories: string[];
  forbiddenAccessories: string[];
  branded: boolean;
};

export type CharacterClothingProfile = {
  characterName: string;
  identity: {
    face: string;
    body: string;
    hair: string;
    personality: string;
  };
  outfits: CharacterOutfit[];
  defaultOutfitId: string;
  customerMayChooseBranding: true;
};

export type ClothingChoice = {
  characterName: string;
  outfitId: string;
  occasion: OutfitOccasion;
  garments: string;
  accessories: string[];
  branded: boolean;
  allowedLogos: string[];
  forbiddenLogos: string[];
  reason: string;
};

export type SceneClothingContext = {
  location?: string | null;
  occasion?: string | null;
  season?: string | null;
  activity?: string | null;
  role?: string | null;
  previousOutfitId?: string | null;
  customerInstruction?: string | null;
  brandedClothing?: boolean | null;
};

const DESIGNER_WORK: CharacterOutfit = {
  id: "designer-work",
  occasion: "work",
  garments: "navy beret, navy work shirt, navy apron, dark trousers, black work shoes",
  allowedLogos: ["HomeCheff DESIGNER"],
  forbiddenLogos: ["invented brand", "random emblem"],
  accessories: ["paint palette", "paint brush"],
  forbiddenAccessories: [],
  branded: true,
};

const DESIGNER_VISIT: CharacterOutfit = {
  id: "designer-christmas-visit",
  occasion: "visit",
  garments: "navy beret, burgundy knitted sweater, dark neat trousers, elegant ankle boots",
  allowedLogos: [],
  forbiddenLogos: ["HomeCheff", "DESIGNER", "HomeCheff DESIGNER", "invented brand", "random emblem"],
  accessories: [],
  forbiddenAccessories: ["work apron", "paint palette", "paint brush", "work tools", "profession label"],
  branded: false,
};

const RASTA_WINTER: CharacterOutfit = {
  id: "rasta-winter-christmas",
  occasion: "winter",
  garments: "dark-green knitted winter sweater, dark jeans, casual shoes, recognizable dreadlocks, no hair accessories",
  allowedLogos: [],
  forbiddenLogos: ["HomeCheff", "chef-hat emblem", "white jacket emblem", "invented brand"],
  accessories: [],
  forbiddenAccessories: ["hair accessories", "jacket with emblem"],
  branded: false,
};

const CHEFF_WINTER: CharacterOutfit = {
  id: "cheff-winter-christmas",
  occasion: "winter",
  garments: "recognizable white chef hat, cream knitted winter sweater, dark trousers, powdered sugar around the mouth and on the sweater, bitten oliebol in hand",
  allowedLogos: [],
  forbiddenLogos: ["HomeCheff", "CHEFF", "CHEF", "invented brand"],
  accessories: [],
  forbiddenAccessories: ["work apron", "CHEFF clothing text"],
  branded: false,
};

const SERGIO_WINTER: CharacterOutfit = {
  id: "sergio-winter-christmas",
  occasion: "winter",
  garments: "dark-blue half-zip sweater, white shirt visible at the collar, dark jeans, neat white sneakers",
  allowedLogos: [],
  forbiddenLogos: ["HomeCheff", "CHEFF", "DESIGNER", "invented brand"],
  accessories: [],
  forbiddenAccessories: ["polo from earlier episodes", "chef hat", "apron", "powdered sugar"],
  branded: false,
};

const RASTA_EVERYDAY: CharacterOutfit = {
  id: "rasta-everyday",
  occasion: "leisure",
  garments: "olive-green shirt, white tee, dark jeans, white sneakers",
  allowedLogos: [],
  forbiddenLogos: ["HomeCheff", "chef-hat emblem", "white jacket emblem", "invented brand"],
  accessories: [],
  forbiddenAccessories: [],
  branded: false,
};

const CHEFF_WORK: CharacterOutfit = {
  id: "cheff-work",
  occasion: "work",
  garments: "white chef hat, green apron with the approved CHEFF text, white shirt, green tie",
  allowedLogos: ["HomeCheff CHEFF", "CHEFF"],
  forbiddenLogos: ["CHEF", "invented brand"],
  accessories: [],
  forbiddenAccessories: [],
  branded: true,
};

const SERGIO_EVERYDAY: CharacterOutfit = {
  id: "sergio-everyday",
  occasion: "leisure",
  garments: "own everyday clothes, dark polo, grey jeans, no chef hat, no green apron",
  allowedLogos: [],
  forbiddenLogos: ["HomeCheff", "CHEFF", "DESIGNER", "invented brand"],
  accessories: [],
  forbiddenAccessories: ["chef hat", "green apron"],
  branded: false,
};

export function homecheffClothingLibrary(): CharacterClothingProfile[] {
  return [
    {
      characterName: "DESIGNER",
      identity: { face: "approved DESIGNER face", body: "approved DESIGNER proportions", hair: "wavy brown hair", personality: "warm and spontaneous" },
      outfits: [DESIGNER_WORK, DESIGNER_VISIT],
      defaultOutfitId: DESIGNER_WORK.id,
      customerMayChooseBranding: true,
    },
    {
      characterName: "Rasta",
      identity: { face: "approved Rasta face", body: "approved Rasta proportions", hair: "dreadlocks", personality: "dry and relaxed" },
      outfits: [RASTA_EVERYDAY, RASTA_WINTER],
      defaultOutfitId: RASTA_EVERYDAY.id,
      customerMayChooseBranding: true,
    },
    {
      characterName: "CHEFF",
      identity: { face: "approved CHEFF face", body: "approved CHEFF proportions", hair: "chef hat", personality: "silent comic eater" },
      outfits: [CHEFF_WORK, CHEFF_WINTER],
      defaultOutfitId: CHEFF_WORK.id,
      customerMayChooseBranding: true,
    },
    {
      characterName: "Sergio",
      identity: { face: "approved Sergio face", body: "approved Sergio proportions", hair: "short dark hair", personality: "dry Rotterdam presence" },
      outfits: [SERGIO_EVERYDAY, SERGIO_WINTER],
      defaultOutfitId: SERGIO_EVERYDAY.id,
      customerMayChooseBranding: true,
    },
  ];
}

function canonicalClothingName(name: string): string {
  const stripped = name.trim().replace(/\s+(realistisch|realistic|fotorealistisch|animated|animatie|cartoon|3d)$/i, "").trim();
  const folded = stripped.toLocaleLowerCase("nl");
  if (folded === "cheff" || /(?:^|[\s\-–—])cheff$/.test(folded)) return "CHEFF";
  if (folded === "designer" || /(?:^|[\s\-–—])designer$/.test(folded)) return "DESIGNER";
  if (folded === "rasta" || folded === "rasta entrepreneur" || /(?:^|[\s\-–—])rasta(?:\s+entrepreneur)?$/.test(folded)) return "Rasta";
  if (folded === "sergio" || /(?:^|[\s\-–—])sergio$/.test(folded)) return "Sergio";
  return stripped || name;
}

export function clothingProfileFor(name: string, library = homecheffClothingLibrary()): CharacterClothingProfile | null {
  const canonical = canonicalClothingName(name);
  return library.find((item) => item.characterName.toLocaleLowerCase("nl") === canonical.toLocaleLowerCase("nl")) ?? null;
}

function folded(value: string | null | undefined): string {
  return (value ?? "").toLocaleLowerCase("nl");
}

export function parseCustomerClothingInstruction(message: string | null | undefined): {
  brandedClothing: boolean | null;
  visitLeisure: boolean;
  workwear: boolean;
  otherOutfit: boolean;
  sameAsPrevious: boolean;
} {
  const text = folded(message);
  const unbranded = /zonder branding|geen logo|geen logo's|geen logos|zonder logo|unbranded|no logo|no branding/.test(text);
  const branded = /met branding|met logo|branded clothing|logo op kleding/.test(text) && !unbranded;
  return {
    brandedClothing: unbranded ? false : branded ? true : null,
    visitLeisure: /kerstbezoek|op bezoek|vrijetijd|geen werkkleding|niet aan het werk|christmas visit|leisure|iedereen komt op kerstbezoek/.test(text),
    workwear: (/werkkleding|workwear|in uniform/.test(text) && !/geen werkkleding|niet in werkkleding|zonder werkkleding/.test(text)) || (/\baan het werk\b/.test(text) && !/niet aan het werk|geen werkkleding/.test(text)),
    otherOutfit: /andere outfit|andere kleding|deze keer een andere/.test(text),
    sameAsPrevious: /zelfde kleding als de vorige|dezelfde kleding als de vorige|zelfde outfit als vorige/.test(text),
  };
}

export function occasionFromContext(context: SceneClothingContext): OutfitOccasion {
  const text = `${folded(context.occasion)} ${folded(context.activity)} ${folded(context.role)} ${folded(context.customerInstruction)} ${folded(context.season)} ${folded(context.location)}`;
  const parsed = parseCustomerClothingInstruction(context.customerInstruction);
  if (parsed.visitLeisure || /bezoek|visit|kerst|christmas|feest|party/.test(text)) return "visit";
  if (parsed.workwear) return "work";
  if (/winter/.test(text)) return "winter";
  if (/werk|work|keuken|atelier|studio job/.test(text)) return "work";
  return "leisure";
}

export function selectOutfit(characterName: string, context: SceneClothingContext, library = homecheffClothingLibrary()): ClothingChoice | null {
  const canonical = canonicalClothingName(characterName);
  const profile = clothingProfileFor(canonical, library);
  if (!profile) return null;
  characterName = canonical;
  const parsed = parseCustomerClothingInstruction(context.customerInstruction);
  const occasion = occasionFromContext(context);
  const previous = context.previousOutfitId ? profile.outfits.find((outfit) => outfit.id === context.previousOutfitId) : null;
  const brandedWanted = context.brandedClothing ?? parsed.brandedClothing;
  let outfit = previous
    ?? profile.outfits.find((item) => item.occasion === occasion)
    ?? profile.outfits.find((item) => item.id === profile.defaultOutfitId)
    ?? profile.outfits[0]!;
  const winterVisit = occasion === "visit" || occasion === "festive" || occasion === "winter" || parsed.visitLeisure;
  if (!parsed.workwear && winterVisit) {
    if (characterName === "DESIGNER") outfit = DESIGNER_VISIT;
    if (characterName === "Rasta") outfit = RASTA_WINTER;
    if (characterName === "CHEFF") outfit = CHEFF_WINTER;
    if (characterName === "Sergio") outfit = SERGIO_WINTER;
  }
  if (parsed.sameAsPrevious && previous) outfit = previous;
  if (parsed.otherOutfit && !previous && !winterVisit) {
    const wardrobe = wardrobeFor(characterName);
    const alternate = wardrobe?.outfits.find((item) => item.category === "leisure" || item.category === "winter");
    if (alternate) {
      outfit = {
        ...outfit,
        id: alternate.id,
        garments: alternate.garments,
        accessories: alternate.accessories,
        forbiddenAccessories: alternate.forbiddenAccessories,
        branded: alternate.branded,
        allowedLogos: alternate.allowedLogos,
        forbiddenLogos: alternate.forbiddenLogos,
      };
    }
  }
  if (brandedWanted === false) {
    outfit = { ...outfit, branded: false, allowedLogos: [], forbiddenLogos: [...new Set([...outfit.forbiddenLogos, "HomeCheff", "DESIGNER", "CHEFF"])] };
  }
  if (brandedWanted === true && characterName === "CHEFF" && parsed.workwear) outfit = CHEFF_WORK;
  return {
    characterName,
    outfitId: outfit.id,
    occasion: outfit.occasion,
    garments: outfit.garments,
    accessories: outfit.accessories,
    branded: outfit.branded,
    allowedLogos: outfit.allowedLogos,
    forbiddenLogos: outfit.forbiddenLogos,
    reason: previous
      ? "Eerder gekozen kleding blijft staan tot de klant die wijzigt."
      : `Kleding volgt gelegenheid ${occasion}, locatie en klantinstructie. Een beroep betekent niet automatisch werkkleding.`,
  };
}

export function clothingPrompt(choices: ClothingChoice[]): string {
  if (!choices.length) {
    return "Keep approved identity. Do not add logos, emblems, invented brands or clothing text unless the customer asked for branded clothing. HomeCheff branding is added later in montage, not on clothing.";
  }
  return choices.map((choice) => {
    const logos = choice.allowedLogos.length
      ? `Allowed clothing logos: ${choice.allowedLogos.join(", ")}.`
      : "No logos, no emblems, no clothing text.";
    const banned = choice.forbiddenLogos.length ? `Forbidden clothing marks: ${choice.forbiddenLogos.join(", ")}.` : "";
    const accessories = choice.accessories.length ? `Accessories: ${choice.accessories.join(", ")}.` : "No work tools or profession props.";
    return `${choice.characterName} wears ${choice.garments}. ${logos} ${banned} ${accessories} Keep the same outfit in every scene of this episode.`;
  }).join(" ") + " Do not copy workwear from a library reference when the scene is a visit. HomeCheff branding is added later in montage.";
}

export function episode3ChristmasVisitChoices(customerInstruction?: string | null): ClothingChoice[] {
  const context: SceneClothingContext = {
    location: "living-room",
    occasion: "christmas visit",
    season: "winter",
    activity: "visiting",
    role: "guest",
    customerInstruction: customerInstruction ?? "Iedereen komt op kerstbezoek. Geen werkkleding en geen logo's.",
    brandedClothing: false,
  };
  return ["DESIGNER", "Rasta", "CHEFF", "Sergio"].map((name) => selectOutfit(name, {
    ...context,
    role: name === "DESIGNER" ? "guest" : name === "CHEFF" ? "host cook" : "host",
    brandedClothing: false,
  })!).filter(Boolean);
}

export function identityPromptForCharacter(name: string): string {
  const wardrobe = wardrobeFor(name) ?? homecheffDigitalWardrobe().find((item) => item.identity.characterName === name);
  return wardrobe ? identityOnlyPrompt(wardrobe.identity) : "";
}

export function clothingQcFromOcr(input: {
  shotId: string;
  ocr: string[];
  characters: string[];
  choices?: ClothingChoice[];
  stage?: "plate" | "video";
  authorizedApronText?: string | null;
}): PlateQcFinding[] {
  const text = input.ocr.join(" ").toLocaleLowerCase("nl");
  const findings: PlateQcFinding[] = [];
  const choices = input.choices ?? episode3ChristmasVisitChoices();
  const designer = choices.find((choice) => choice.characterName === "DESIGNER");
  const rasta = choices.find((choice) => choice.characterName === "Rasta");
  const cheff = choices.find((choice) => choice.characterName === "CHEFF");
  const designerLogo = /home\s*che[f]+/.test(text) && /design/.test(text);
  const designerLabel = /\bdesign(?:er|e!?|ers)\b/.test(text);
  if (input.characters.includes("DESIGNER") && designer && !designer.branded) {
    if (designerLogo) {
      findings.push({
        id: `${input.shotId}-clothing-logo`,
        verdict: "fail",
        note: "DESIGNER draagt een niet-toegestaan HomeCheff-logo of beroepstekst op de kleding.",
      });
    } else if (designerLabel) {
      findings.push({
        id: `${input.shotId}-clothing-logo`,
        verdict: "fail",
        note: "DESIGNER draagt een beroepsaanduiding op de kleding tijdens een bezoek.",
      });
    }
  }
  if (input.characters.includes("Rasta") && rasta && /homecheff/.test(text) && !/cheff/.test(text)) {
    findings.push({
      id: `${input.shotId}-clothing-logo`,
      verdict: "fail",
      note: "Rasta draagt niet-toegestane HomeCheff-tekst op de kleding.",
    });
  }
  if (input.characters.includes("CHEFF") && cheff && !cheff.branded && (/homecheff/.test(text) || /\bcheff\b/.test(text))) {
    findings.push({
      id: `${input.shotId}-clothing-logo`,
      verdict: "fail",
      note: "CHEFF draagt in deze aflevering geen schorttekst en geen kledinglogo.",
    });
  }
  if (input.characters.includes("CHEFF") && cheff?.allowedLogos.includes("CHEFF") && /\bchef\b/.test(text) && !/\bcheff\b/.test(text)) {
    const authorized = (input.authorizedApronText ?? "").toLocaleLowerCase("nl");
    const authorizedShowsChef = /\bchef\b/.test(authorized) && !/\bcheff\b/.test(authorized);
    findings.push({
      id: `${input.shotId}-clothing-logo`,
      verdict: authorizedShowsChef ? "needs_human" : "fail",
      note: authorizedShowsChef
        ? "CHEFF-schort volgt de geautoriseerde portretten met CHEF. De kledingregel eist CHEFF. De controle blijft aan."
        : "CHEFF-schort toont CHEF in plaats van de goedgekeurde CHEFF-tekst.",
    });
  }
  if (input.characters.includes("Rasta") && !findings.some((finding) => finding.id.endsWith("clothing-logo"))) {
    findings.push({
      id: `${input.shotId}-clothing-emblem`,
      verdict: "needs_human",
      note: "Een klein embleem op Rasta's jas is met lokale OCR niet betrouwbaar uit te sluiten. Menselijke kledingcontrole blijft nodig.",
    });
  }
  if (!findings.length && input.characters.length) {
    findings.push({
      id: `${input.shotId}-clothing`,
      verdict: "needs_human",
      note: `Kledingcontinuïteit (${input.stage ?? "plate"}) vraagt nog een kijkcontrole tegen de goedgekeurde outfit.`,
    });
  }
  return findings;
}

export function clothingRepairQuote(plates: string[]): {
  plates: string[];
  localPossible: string[];
  paidRequired: string[];
  estimatedUsdMin: number;
  estimatedUsdMax: number;
  started: false;
} {
  const paidRequired = [...new Set(plates.filter((id) => !/commercial|flashback-transition/.test(id)))];
  return {
    plates,
    localPossible: [],
    paidRequired,
    estimatedUsdMin: Math.round(paidRequired.length * 0.0638 * 10000) / 10000,
    estimatedUsdMax: Math.round(paidRequired.length * 0.0889 * 10000) / 10000,
    started: false,
  };
}
