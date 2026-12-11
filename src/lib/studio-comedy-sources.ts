/**
 * Extra stills for the approved Dutch comedy.
 * The 990 HC quote does not include these. Nothing here starts a provider call.
 */

import { openAiImageModelSupportsEdit, resolveOpenAiImageModel } from "@/lib/openai-image-generation";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

export const COMEDY_STILL_ACTION = "image_generation" as const;
/** Locked catalog row the live gate already charges. Not a new tariff. */
export const COMEDY_STILL_HC = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
/** Registry reserved cost for image_generation. Not a new tariff. */
export const COMEDY_STILL_PROVIDER_USD = 0.04;
export const COMEDY_UNCHANGED_HC = 990;

export const COMEDY_STILL_KINDS = ["character", "scene", "animation", "library", "location", "prop"] as const;
export type ComedyStillKind = (typeof COMEDY_STILL_KINDS)[number];

export const COMEDY_GARDEN_DESCRIPTION =
  "Verticaal 9:16. Rasta, de goedgekeurde 3D-mascotte met dreadlocks, olijfgroen shirt en witte schoenen, staat in een zonnige moestuin. Tomatenplanten, paprika's en pepers zijn duidelijk te zien. Geen tekst.";

export const COMEDY_BASKET_DESCRIPTION =
  "Verticaal 9:16. Dezelfde tuin en dezelfde Rasta. Op de voorgrond een mand met rijpe tomaten, paprika's en pepers. Geen tekst.";

export const COMEDY_GARDEN_PROVIDER_PROMPT =
  "Vertical 9:16 still in the same 3D mascot style as the approved Rasta reference. Rasta, with dreadlocks, an olive shirt and white shoes, stands in a sunny home vegetable garden. Tomato plants, bell-pepper plants and chili plants are clearly visible. No text, no watermark, no extra characters.";

export const COMEDY_BASKET_PROVIDER_PROMPT =
  "Vertical 9:16 still in the same 3D mascot style as the approved Rasta reference. The same sunny home vegetable garden. In the foreground a basket of ripe tomatoes, bell peppers and chillies. Rasta may stand beside the basket. No text, no watermark, no extra characters.";

export type ComedyStillOffer = {
  action: typeof COMEDY_STILL_ACTION;
  provider: "openai";
  model: string;
  route: "/v1/images/edits" | "/v1/images/generations";
  hcEach: number;
  providerUsdEach: number;
  count: number;
  extraHc: number;
  unchangedHc: number;
  combinedHc: number;
  started: false;
  references: string[];
  garden: { description: string; providerPrompt: string; action: string };
  basket: { description: string; providerPrompt: string; action: string };
};

export function buildComedyStillOffer(): ComedyStillOffer {
  const model = resolveOpenAiImageModel();
  const edits = openAiImageModelSupportsEdit(model);
  const extraHc = COMEDY_STILL_HC * 2;
  return {
    action: COMEDY_STILL_ACTION,
    provider: "openai",
    model,
    route: edits ? "/v1/images/edits" : "/v1/images/generations",
    hcEach: COMEDY_STILL_HC,
    providerUsdEach: COMEDY_STILL_PROVIDER_USD,
    count: 2,
    extraHc,
    unchangedHc: COMEDY_UNCHANGED_HC,
    combinedHc: COMEDY_UNCHANGED_HC + extraHc,
    started: false,
    references: ["Rasta, goedgekeurd portret", "CHEFF, alleen als stijlreferentie"],
    garden: {
      description: COMEDY_GARDEN_DESCRIPTION,
      providerPrompt: COMEDY_GARDEN_PROVIDER_PROMPT,
      action: "Referentiebewerking vanuit het goedgekeurde Rasta-portret",
    },
    basket: {
      description: COMEDY_BASKET_DESCRIPTION,
      providerPrompt: COMEDY_BASKET_PROVIDER_PROMPT,
      action: "Referentiebewerking vanuit het goedgekeurde Rasta-portret",
    },
  };
}

export function parseComedyStillId(value: string): { kind: ComedyStillKind; id: string } | null {
  const split = value.indexOf(":");
  if (split <= 0) return null;
  const kind = value.slice(0, split);
  const id = value.slice(split + 1).trim();
  if (!COMEDY_STILL_KINDS.includes(kind as ComedyStillKind)) return null;
  if (!id || id.includes("..") || id.includes("/")) return null;
  return { kind: kind as ComedyStillKind, id };
}

export function ownedProductionUpload(userId: string, storageKey: string, url: string): boolean {
  const key = storageKey.trim();
  const prefix = `production/${userId}/`;
  if (!key.startsWith(prefix) || key.includes("..")) return false;
  try {
    const parsed = new URL(url);
    return parsed.pathname.includes(key);
  } catch {
    return false;
  }
}
