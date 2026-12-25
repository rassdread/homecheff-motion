/**
 * Scale and location continuity for live productions.
 * A later shot of the same place keeps the same room. A new place does not inherit the previous plate.
 */

export type LocationBible = {
  id: string;
  name: string;
  locationType: string;
  indoorOutdoor: "indoor" | "outdoor";
  layout: string;
  objects: string[];
  requiredEnvironmentElements: string[];
  forbiddenEnvironmentElements: string[];
  referenceIds: string[];
};

export type ShotLocationFields = {
  locationId: string;
  locationDescription: string;
  locationReferenceIds: string[];
  locationType: string;
  indoorOutdoor: "indoor" | "outdoor";
  requiredEnvironmentElements: string[];
  forbiddenEnvironmentElements: string[];
  characterReferenceIds: string[];
  productReferenceIds: string[];
  continuityGroup: string;
  transitionType: "cut" | "match_cut" | "none";
  returnToLocationId: string | null;
};

export const HOMECHEFF_LIVING_ROOM: LocationBible = {
  id: "living-room",
  name: "Feestelijke woonkamer",
  locationType: "home",
  indoorOutdoor: "indoor",
  layout: "Rasta's decorated living room with the same plant, pot, furniture and warm Christmas lights.",
  objects: ["decorated houseplant", "one plant pot", "exactly five hanging oliebollen", "living-room furniture"],
  requiredEnvironmentElements: ["decorated houseplant", "same plant pot", "exactly five oliebollen", "living-room furniture"],
  forbiddenEnvironmentElements: ["oliebollen stall", "sales counter", "street vending", "miniature stall", "shop interior", "fryer", "market stand"],
  referenceIds: [],
};

export const HOMECHEFF_OUTDOOR_STALL: LocationBible = {
  id: "outdoor-stall",
  name: "Oliebollenkraam buiten",
  locationType: "street",
  indoorOutdoor: "outdoor",
  layout: "Full-size Dutch oliebollen stall on a winter street or square, adult counter height, real human scale.",
  objects: ["full-size stall", "adult seller", "normal counter", "fresh oliebollen", "paper bags"],
  requiredEnvironmentElements: ["outdoor winter street", "full-size stall", "adult seller", "normal counter height"],
  forbiddenEnvironmentElements: ["living room", "decorated houseplant", "indoor furniture", "plant pot", "HomeCheff series characters", "miniature stall", "stall on a table"],
  referenceIds: [],
};

export const HOMECHEFF_PRODUCT_CLOSEUP: LocationBible = {
  id: "product-closeup",
  name: "Productclose-up bij de kraam",
  locationType: "product",
  indoorOutdoor: "outdoor",
  layout: "Close-up of freshly baked oliebollen at the outdoor stall location.",
  objects: ["fresh oliebollen", "powdered sugar", "paper bag"],
  requiredEnvironmentElements: ["real-size fried oliebollen"],
  forbiddenEnvironmentElements: ["living room", "decorated houseplant", "series characters", "miniature stall"],
  referenceIds: [],
};

export function locationBible(locationId: string): LocationBible {
  if (locationId === "outdoor-stall") return HOMECHEFF_OUTDOOR_STALL;
  if (locationId === "product-closeup") return HOMECHEFF_PRODUCT_CLOSEUP;
  if (locationId === "living-room" || locationId === "series-ending") return HOMECHEFF_LIVING_ROOM;
  if (/^outdoor-\d+$/.test(locationId) || /garden|tuin|moestuin/.test(locationId)) {
    return {
      id: locationId,
      name: locationId,
      locationType: "garden",
      indoorOutdoor: "outdoor",
      layout: "Outdoor home vegetable garden in natural daylight.",
      objects: [],
      requiredEnvironmentElements: [],
      forbiddenEnvironmentElements: ["living-room furniture"],
      referenceIds: [],
    };
  }
  return {
    id: locationId,
    name: locationId,
    locationType: "scene",
    indoorOutdoor: "indoor",
    layout: "The approved location for this scene.",
    objects: [],
    requiredEnvironmentElements: [],
    forbiddenEnvironmentElements: [],
    referenceIds: [],
  };
}

export function locationForShot(input: { id: string; prompt: string; offScreen?: boolean; locationId?: string }): string {
  if (input.locationId) return input.locationId;
  const text = `${input.id} ${input.prompt}`.toLocaleLowerCase("nl");
  if (/commercial-stall|commercial-fry|commercial-pack|oliebollenkraam|outdoor|winter street|buiten/.test(text) && !/living room|woonkamer/.test(text)) {
    return "outdoor-stall";
  }
  if (/commercial-closeup|close-up of warm|product-closeup/.test(text)) return "product-closeup";
  if (/bag-closeup/.test(text)) return "living-room";
  if (/living room|woonkamer|home|plant/.test(text)) return "living-room";
  return input.offScreen ? "commercial" : "scene";
}

export function attachLocationFields(input: {
  id: string;
  prompt: string;
  characters: string[];
  locationId?: string;
  previousLocationId?: string | null;
  returnToLocationId?: string | null;
}): ShotLocationFields {
  const locationId = locationForShot(input);
  const bible = locationBible(locationId);
  const changed = Boolean(input.previousLocationId) && input.previousLocationId !== locationId;
  return {
    locationId,
    locationDescription: bible.layout,
    locationReferenceIds: bible.referenceIds,
    locationType: bible.locationType,
    indoorOutdoor: bible.indoorOutdoor,
    requiredEnvironmentElements: bible.requiredEnvironmentElements,
    forbiddenEnvironmentElements: bible.forbiddenEnvironmentElements,
    characterReferenceIds: input.characters,
    productReferenceIds: locationId === "living-room" ? ["oliebollen"] : ["oliebollen", "paper-bag"],
    continuityGroup: locationId,
    transitionType: changed ? "match_cut" : "cut",
    returnToLocationId: input.returnToLocationId ?? (changed && locationId === "living-room" ? "living-room" : null),
  };
}

export function mayReuseContinuityPlate(previousLocation: string | null, nextLocation: string): boolean {
  return Boolean(previousLocation) && previousLocation === nextLocation;
}

export function scalePromptRequired(prompt: string): boolean {
  return /adult|scale|proportion|full-size|human scale/i.test(prompt);
}

export function miniatureRisk(prompt: string): boolean {
  return /miniature|miniatuur|dollhouse|poppenhuis|toy scale|stall on a table/i.test(prompt) === false
    ? /tiny stall|small stall in the living/i.test(prompt)
    : false;
}

export function livingRoomInstructionLeaked(prompt: string, locationId: string): boolean {
  if (locationId === "living-room") return false;
  const positive = prompt.replace(/\bno living room\b/gi, "").replace(/\bgeen woonkamer\b/gi, "");
  return /living room|woonkamer|same pot|hanging oliebollen|Rasta's recognizable home/i.test(positive);
}

export function locationReferenceLeak(input: {
  locationId: string;
  deliveredKinds: Array<"character" | "location" | "product" | "logo" | "voice" | "video" | "continuity">;
  deliveredLocationIds?: string[];
}): boolean {
  if (input.locationId === "living-room") return false;
  if (input.deliveredKinds.includes("continuity") && input.locationId !== "living-room") return true;
  return (input.deliveredLocationIds ?? []).some((id) => id === "living-room");
}

export function locationQc(input: {
  locationId: string;
  prompt: string;
  previousLocationId?: string | null;
  reusedContinuityFrom?: string | null;
  seenForbidden?: string[];
}): Array<{ id: string; verdict: "pass" | "fail" | "needs_human"; note: string }> {
  const leaked = livingRoomInstructionLeaked(input.prompt, input.locationId);
  const continuityLeak = Boolean(input.reusedContinuityFrom && input.reusedContinuityFrom !== input.locationId);
  const forbidden = input.seenForbidden ?? [];
  return [
    { id: "LOCATION_SEPARATION_VERIFIED", verdict: leaked || continuityLeak ? "fail" : "pass", note: leaked || continuityLeak ? "Locatie-instructies of continuïteit lopen door elkaar." : "De scène houdt een eigen locatie." },
    { id: "LOCATION_REFERENCE_ISOLATION_VERIFIED", verdict: continuityLeak ? "fail" : "pass", note: "Een nieuwe locatie krijgt geen plaat van de vorige locatie." },
    { id: "CROSS_LOCATION_CONTAMINATION_DETECTED", verdict: leaked || forbidden.length ? "fail" : "needs_human", note: forbidden.join(", ") || "Ongewenste objecten uit een andere locatie vragen beeldcontrole." },
    { id: "RETURN_TO_ORIGINAL_LOCATION_VERIFIED", verdict: input.locationId === "living-room" && input.previousLocationId && input.previousLocationId !== "living-room" ? "needs_human" : "pass", note: "Terugkeer naar de oorspronkelijke locatie gebruikt de goedgekeurde locatiereferenties." },
    { id: "REALISTIC_ENVIRONMENT_SCALE_VERIFIED", verdict: scalePromptRequired(input.prompt) ? "needs_human" : "fail", note: "Omgevingsschaal blijft een beeldcontrole." },
    { id: "TRANSITION_CONTINUITY_VERIFIED", verdict: "needs_human", note: "De montageknip tussen locaties blijft een kijkcontrole." },
    { id: "UNWANTED_PREVIOUS_LOCATION_OBJECTS_DETECTED", verdict: forbidden.length ? "fail" : "needs_human", note: forbidden.join(", ") || "Objecten uit de vorige locatie vragen beeldcontrole." },
  ];
}
