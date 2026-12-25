/**
 * Multimodal plate findings without a provider call.
 * Garden plants and undetected mascots stay review items unless the shot is an end card.
 */

import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";

export type MultimodalPlateObservation = {
  hangingFriedBalls?: number | null;
  indoorPlantVisible?: boolean;
  outdoorStreetVisible?: boolean;
  livingRoomFurnitureVisible?: boolean;
  apronText?: string | null;
  miniatureOrToyScale?: boolean;
  mouthOpenAsIfSpeaking?: boolean;
  peopleCount?: number;
  readableText?: string[];
};

export function multimodalFindingsFromObservation(input: {
  shotId: string;
  parsed: MultimodalPlateObservation;
  endCard?: boolean;
  garden?: boolean;
  mascot?: boolean;
  neutralCheffClothing?: boolean;
}): PlateQcFinding[] {
  const parsed = input.parsed;
  const findings: PlateQcFinding[] = [];
  if (typeof parsed.hangingFriedBalls === "number" && parsed.hangingFriedBalls > 5) {
    findings.push({ id: `${input.shotId}-products`, verdict: "needs_human", note: "Multimodale telling wijkt af en vraagt menselijke controle voordat een plaat wordt afgekeurd." });
  }
  const gardenPlate = input.garden === true;
  if (!gardenPlate && parsed.indoorPlantVisible && parsed.outdoorStreetVisible) {
    findings.push({ id: `${input.shotId}-location`, verdict: "fail", note: "Binnen- en buitenlocatie zijn in hetzelfde beeld vermengd." });
  }
  if (parsed.indoorPlantVisible && parsed.livingRoomFurnitureVisible && parsed.outdoorStreetVisible) {
    findings.push({ id: `${input.shotId}-location`, verdict: "fail", note: "De buitenopname toont nog woonkamerkenmerken." });
  }
  if (input.neutralCheffClothing && parsed.apronText && (/\bchef\b/i.test(parsed.apronText) || /\bcheff\b/i.test(parsed.apronText) || /home\s*che(?:f{1,2})/i.test(parsed.apronText))) {
    findings.push({ id: `${input.shotId}-apron`, verdict: "fail", note: "Op de kleding staat nog CHEF, CHEFF of HomeCheff-tekst. Het schort moet neutraal blijven." });
  } else if (parsed.apronText && /\bchef\b/i.test(parsed.apronText) && !/\bcheff\b/i.test(parsed.apronText) && !/designer/i.test(parsed.apronText)) {
    findings.push({ id: `${input.shotId}-apron`, verdict: "fail", note: "Het schort toont CHEF in plaats van CHEFF." });
  }
  if (parsed.apronText && /home\s*che(?:f\b|tt)|homechett/i.test(parsed.apronText) && !/homecheff/i.test(parsed.apronText)) {
    findings.push({ id: `${input.shotId}-wordmark`, verdict: "fail", note: "Het schort spelt HomeCheff niet zoals het officiële woordmerk." });
  }
  if (parsed.miniatureOrToyScale) {
    findings.push({ id: `${input.shotId}-miniature`, verdict: "needs_human", note: "Multimodale schaalinschatting is niet zeker genoeg voor automatische afkeuring." });
  }
  if ((parsed.peopleCount ?? 0) === 0 && input.mascot) {
    findings.push({ id: `${input.shotId}-mascot`, verdict: "needs_human", note: "De detector of het visionmodel telde geen mens. Een mascotte of animatiepersonage vraagt menselijke controle, geen automatische afkeuring op personagetelling." });
  } else if (input.endCard && (parsed.peopleCount ?? 0) === 0 && (parsed.readableText ?? []).some((line) => /homecheff/i.test(line)) && parsed.indoorPlantVisible) {
    findings.push({ id: `${input.shotId}-endpose`, verdict: "fail", note: "De afsluiting toont geen gezamenlijke eindpose van de personages." });
  }
  if (!findings.length) {
    findings.push({ id: `${input.shotId}-multimodal`, verdict: "needs_human", note: "Multimodale controle vond geen automatische afkeuring. Menselijke interne controle blijft nodig." });
  }
  return findings;
}
