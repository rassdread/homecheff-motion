/**
 * Visual style for one production.
 * The HomeCheff series style is not applied to another customer.
 */

export type StyleName = "photorealistic" | "stylized-3d" | "undecided";

export type SeriesStyle = {
  ownerId: string;
  projectId: string;
  environmentStyle: StyleName;
  productStyle: StyleName;
  objectStyle: StyleName;
  lightingStyle: "natural-daylight";
  materialStyle: StyleName;
  cameraStyle: "vertical-9-16";
  motionStyle: "realistic";
  characterStyles: Record<string, StyleName>;
  stonePath: boolean;
};

const HOMECHEFF: SeriesStyle = {
  ownerId: "local-steve",
  projectId: "local-episode-onder-de-lampen",
  environmentStyle: "photorealistic",
  productStyle: "photorealistic",
  objectStyle: "photorealistic",
  lightingStyle: "natural-daylight",
  materialStyle: "photorealistic",
  cameraStyle: "vertical-9-16",
  motionStyle: "realistic",
  characterStyles: {
    rasta: "stylized-3d",
    cheff: "stylized-3d",
    designer: "stylized-3d",
    sergio: "photorealistic",
  },
  stonePath: true,
};

export function seriesStyleFor(ownerId: string, projectId: string): SeriesStyle | null {
  if (ownerId === HOMECHEFF.ownerId && projectId === HOMECHEFF.projectId) return HOMECHEFF;
  return null;
}

export function styleFromSentence(ownerId: string, text: string): SeriesStyle {
  const cartoonMascot = /mascotte|tekenfilm/.test(text.toLocaleLowerCase("nl"));
  return {
    ownerId,
    projectId: "eigen-productie",
    environmentStyle: "photorealistic",
    productStyle: "photorealistic",
    objectStyle: "photorealistic",
    lightingStyle: "natural-daylight",
    materialStyle: "photorealistic",
    cameraStyle: "vertical-9-16",
    motionStyle: "realistic",
    characterStyles: cartoonMascot ? { mascotte: "stylized-3d" } : {},
    stonePath: /hak|steen|tuinpad/.test(text.toLocaleLowerCase("nl")),
  };
}

export type ClothingVariant = "ORIGINAL" | "UNBRANDED" | "BRANDED" | "CUSTOM_OUTFIT" | "CUSTOM_BRANDING";

export type CharacterVariant = {
  id: string;
  characterId: string;
  variant: ClothingVariant;
  sourceFile: string | null;
  logos: string[];
  available: boolean;
};

export const LAMP_CHARACTER_VARIANTS: CharacterVariant[] = [
  { id: "rasta-branded", characterId: "rasta", variant: "BRANDED", sourceFile: "phase-51f26-garden/references/rasta-identity.jpg", logos: ["borstzak"], available: true },
  { id: "rasta-neutral", characterId: "rasta", variant: "UNBRANDED", sourceFile: null, logos: [], available: false },
  { id: "cheff-branded", characterId: "cheff", variant: "BRANDED", sourceFile: "phase-51f26-garden/references/cheff-identity.jpg", logos: ["muts", "schort"], available: true },
  { id: "cheff-neutral", characterId: "cheff", variant: "UNBRANDED", sourceFile: null, logos: [], available: false },
  { id: "sergio-photo", characterId: "sergio", variant: "ORIGINAL", sourceFile: null, logos: [], available: true },
];
