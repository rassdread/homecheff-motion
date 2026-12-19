/**
 * The two prepared character stills.
 * The looks stay as already chosen. This file does not read a new sentence.
 * A paying customer cannot pass the owner gate.
 */

import { MEASURED_CHARACTER_USD } from "@/lib/comedy-production-board";

export const LOOK_PLATE_CEILING_USD = 0.8;

/** The series look. A new place does not change it. Character plates and later location plates both carry this sentence. */
export const SERIES_LOOK_RULE = "The room, furniture, plants, tools, lamps, doors and products stay photoreal. Only a fictional mascot stays a stylized 3D cartoon. A photoreal person stays photoreal. Do not spread the cartoon look onto the room or onto another person. Match the light, contact shadows, perspective and scale.";
export const SIMULATED_LOOK_ORDER_KEY = "twee-beelden-lokaal";
export const LIVE_LOOK_ORDER_KEY = "twee-beelden-echt";

export const PREPARED_LOOK_PLATES = [
  {
    name: "DESIGNER",
    change: "Nieuwe volwassen variant van hetzelfde personage. Lange golvende bruine haren met honingblonde highlights, donkerblauwe baret, aansluitende lila blouse, elegant decolleté, donkerblauwe high-waist pantalon en elegante enkellaarsjes met hak. Charmant, speels en zelfverzekerd, mond ontspannen dicht. Geen schort, handschoenen, kwast of palet. Volledig lichaam. De oorspronkelijke plaat en de Lucy-stem blijven.",
    prompt: `One new full-body plate of the same adult female 3D mascot. Keep her recognizable identity. Long wavy brown hair with honey-blonde highlights, fully in frame. Dark-blue beret. Fitted lilac blouse with an elegant neckline. Dark-blue high-waist trousers. Elegant ankle boots with heels, fully visible. Charming, playful and confident, relaxed closed mouth, suitable for later animation. No apron, no gloves, no paintbrush and no palette. No text, subtitle, logo or end card. Do not add a second person. ${SERIES_LOOK_RULE}`,
  },
  {
    name: "Sergio",
    change: "De Baas, dezelfde fotorealistische persoon. Gebroken witte polo, donkerblauwe chino, witte leren sneakers, strakker kapsel met de herkenbare krullen, bestaande gezichtsbeharing, geen horloge en geen sieraden. Armen natuurlijk over elkaar, rechte ontspannen houding, kin licht omhoog, rustige blik, gesloten mond. Volledig lichaam. De oorspronkelijke outfit en plaat blijven bewaard.",
    prompt: `One new full-body plate of the same photoreal person. Keep the identity, body build, age, facial hair and recognizable curls. Broken-white polo, dark-blue chinos and white leather sneakers, all fully visible. Tighter neat hair. No watch and no added jewelry. Arms naturally crossed, upright relaxed posture, confident, chin slightly raised, calm gaze, closed mouth, no wide grin. No text, subtitle, logo or end card. Do not add a second person. ${SERIES_LOOK_RULE}`,
  },
] as const;

export function twoLookPlateQuote(): { designerUsd: number; sergioUsd: number; expectedUsd: number; maximumUsd: number } {
  const measured = Object.values(MEASURED_CHARACTER_USD);
  const designerUsd = Math.round((measured.reduce((total, value) => total + value, 0) / measured.length) * 10000) / 10000;
  const sergioUsd = MEASURED_CHARACTER_USD.sergio;
  return {
    designerUsd,
    sergioUsd,
    expectedUsd: Math.round((designerUsd + sergioUsd) * 10000) / 10000,
    maximumUsd: LOOK_PLATE_CEILING_USD,
  };
}

export function lookOrderDecision(input: {
  fixture: boolean;
  localDatabase: boolean;
  owner: boolean;
  confirmed: boolean;
  simulate: boolean;
  executeLive: boolean;
  released: boolean;
  expectedUsd: number;
  maximumUsd: number;
}): { action: "simulate" | "live" | "refuse"; code: string } {
  if (!input.localDatabase) return { action: "refuse", code: "LOCAL_DATABASE_REQUIRED" };
  if (!input.fixture || !input.owner) return { action: "refuse", code: "UNPRICED_PROVIDER_BLOCKED" };
  if (!input.confirmed) return { action: "refuse", code: "APPROVAL_REQUIRED" };
  if (!(input.expectedUsd > 0) || input.expectedUsd > input.maximumUsd || input.maximumUsd > LOOK_PLATE_CEILING_USD) {
    return { action: "refuse", code: "BUDGET_EXCEEDED" };
  }
  if (input.simulate && input.executeLive) return { action: "refuse", code: "MIXED_ORDER" };
  if (input.simulate) return { action: "simulate", code: "SIMULATED" };
  if (input.executeLive && input.released) return { action: "live", code: "LIVE" };
  return { action: "refuse", code: "LIVE_NOT_RELEASED" };
}

/** The next plate is called only when its estimate still fits under the ceiling. */
export function nextPlateAllowed(spentUsd: number, nextEstimateUsd: number, ceilingUsd: number): boolean {
  if (!(spentUsd >= 0) || !(nextEstimateUsd > 0) || !(ceilingUsd > 0)) return false;
  return Math.round((spentUsd + nextEstimateUsd) * 10000) / 10000 <= ceilingUsd;
}
