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
  "Verticaal 9:16. Het bestaande goedgekeurde Rasta-personage staat trots in een zonnige tuin, naast twee à drie duidelijk zichtbare cannabisplanten met herkenbare bladeren. Gezicht, huidskleur, dreadlocks, lichaamsbouw, olijfgroen shirt, witte schoenen en de overige vastgelegde kleding blijven zoals het portret. De planten zijn botanisch realistisch. Rasta blijft in de stijl van zijn referentie. Zijn gezicht is groot en goed zichtbaar. Geen tekst, logo of watermerk.";

export const COMEDY_BASKET_DESCRIPTION =
  "Verticaal 9:16. Dezelfde tuin, dezelfde Rasta, dezelfde kleding, belichting en stijl. Rasta houdt een mand vast met rijpe tomaten, paprika's en pepers. Mand en groenten zijn duidelijk zichtbaar en zijn gezicht blijft goed zichtbaar. Geen tekst, logo of watermerk.";

export const COMEDY_GARDEN_PROVIDER_PROMPT =
  "Vertical 9:16 image. Use the supplied approved Rasta portrait as the character reference. The same character stands proudly in a sunny garden beside two or three clearly recognizable cannabis plants with their characteristic leaves. Keep his face, skin tone, dreadlocks, build, olive-green shirt, white shoes, other approved clothing and accessories, and the visual style of the reference. Do not turn him photorealistic. Render the plants with a realistic botanical look and place them naturally in the scene. Keep his face large and clearly visible for a speaking close-up. No text, subtitles, logos, or watermarks. No extra characters.";

export const COMEDY_BASKET_PROVIDER_PROMPT =
  "Vertical 9:16 image. Keep the same garden, the same Rasta, the same clothing, lighting and visual style as the supplied reference. He holds a basket of ripe tomatoes, bell peppers and chillies. The basket and vegetables are clearly visible. His face stays large and clearly visible. No text, logos, or burned-in subtitles. No extra characters.";

export const COMEDY_STILL_CONTINUITY_NOTE =
  "Rasta's drie spreekshots gebruiken deze twee beelden. De bestaande lipsync snijdt zijn gezicht uit dat beeld. CHEFFs drie zinnen blijven op zijn goedgekeurde portret. Een extra CHEFF-tuinbeeld zit niet in deze 24 HC.";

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
  continuityNote: string;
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
    references: ["Rasta, goedgekeurd portret"],
    continuityNote: COMEDY_STILL_CONTINUITY_NOTE,
    garden: {
      description: COMEDY_GARDEN_DESCRIPTION,
      providerPrompt: COMEDY_GARDEN_PROVIDER_PROMPT,
      action: "Referentiebewerking vanuit het goedgekeurde Rasta-portret",
    },
    basket: {
      description: COMEDY_BASKET_DESCRIPTION,
      providerPrompt: COMEDY_BASKET_PROVIDER_PROMPT,
      action: "Referentiebewerking vanuit het tuinbeeld, met het Rasta-portret als identiteit",
    },
  };
}

/** Rasta's lines use the garden or basket still. CHEFF stays on the approved portrait. */
export function comedyLipsyncPlate(input: {
  stepId: string;
  portraitUrl: string;
  gardenUrl?: string | null;
  basketUrl?: string | null;
}): string {
  if (input.stepId.includes("rasta-basket") && input.basketUrl) return input.basketUrl;
  if (input.stepId.includes("rasta") && input.gardenUrl) return input.gardenUrl;
  return input.portraitUrl;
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
