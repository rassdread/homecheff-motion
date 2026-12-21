/**
 * Spatial checks for impossible intersections.
 * Uncertain geometry never becomes PASS.
 */

import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";

export type SpatialObservation = {
  shotId: string;
  personBoxes?: Array<{ x: number; y: number; width: number; height: number }>;
  counterBox?: { x: number; y: number; width: number; height: number } | null;
  glassBox?: { x: number; y: number; width: number; height: number } | null;
  wallIntersectionSuspected?: boolean | null;
  handoverPlausible?: boolean | null;
  rejectedAsset?: boolean;
};

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function spatialIntersectionQc(input: SpatialObservation): PlateQcFinding[] {
  const findings: PlateQcFinding[] = [];
  if (input.rejectedAsset) {
    findings.push({
      id: `${input.shotId}-spatial`,
      verdict: "fail",
      note: "Deze afbeelding is afgekeurd wegens een ruimtelijk onmogelijke positie en mag niet opnieuw worden gebruikt.",
    });
    return findings;
  }
  if (input.wallIntersectionSuspected === true) {
    findings.push({
      id: `${input.shotId}-spatial`,
      verdict: "fail",
      note: "Een persoon of arm lijkt door een wand, vitrine of balie te gaan.",
    });
  } else if (input.wallIntersectionSuspected == null) {
    findings.push({
      id: `${input.shotId}-spatial`,
      verdict: "needs_human",
      note: "Ruimtelijke doorsnijding is niet zeker uitgesloten.",
    });
  } else {
    findings.push({
      id: `${input.shotId}-spatial`,
      verdict: "pass",
      note: "Geen ruimtelijke doorsnijding vastgesteld.",
    });
  }

  const counter = input.counterBox;
  if (counter && input.personBoxes?.length) {
    const through = input.personBoxes.some((person) => {
      const torso = { x: person.x, y: person.y + person.height * 0.35, width: person.width, height: person.height * 0.4 };
      return overlaps(torso, counter) && person.y + person.height > counter.y + counter.height * 0.55;
    });
    if (through) {
      findings.push({
        id: `${input.shotId}-counter`,
        verdict: "fail",
        note: "Een lichaam lijkt door de balie of een meubel te gaan.",
      });
    }
  } else if (/handover|counter|balie|kraam/.test(input.shotId)) {
    findings.push({
      id: `${input.shotId}-counter`,
      verdict: "needs_human",
      note: "De positie achter de balie is niet automatisch bevestigd.",
    });
  }

  if (input.handoverPlausible === false) {
    findings.push({
      id: `${input.shotId}-handover`,
      verdict: "fail",
      note: "De productoverdracht is anatomisch of ruimtelijk niet aannemelijk.",
    });
  } else if (input.handoverPlausible == null && /handover/.test(input.shotId)) {
    findings.push({
      id: `${input.shotId}-handover`,
      verdict: "needs_human",
      note: "De overdracht vraagt menselijke ruimtelijke controle.",
    });
  }

  return findings;
}

export function spatialQcNeverPassesWhenUncertain(findings: PlateQcFinding[]): boolean {
  return findings.every((finding) => finding.verdict !== "pass" || !/niet zeker|niet automatisch/.test(finding.note));
}
