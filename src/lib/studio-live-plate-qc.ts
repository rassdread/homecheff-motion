/**
 * Local plate checks from Vision observations.
 * A present file is not a pass. Uncertain pictures stay in human review.
 */

export type VisionBox = { x: number; y: number; width: number; height: number; confidence?: number };

export type PlateObservation = {
  ocr: string[];
  faces: VisionBox[];
  humans: VisionBox[];
  hands: VisionBox[];
  error?: string | null;
};

export type PlateQcFinding = {
  id: string;
  verdict: "pass" | "fail" | "needs_human" | "uncertain";
  note: string;
};

const MINIATURE_HUMAN_HEIGHT = 0.42;
const SERIES_HUMAN_HEIGHT = 0.7;

export function plateQcFromObservation(input: {
  shotId: string;
  observation: PlateObservation | null;
  expectedHumans: number;
  locationId?: string | null;
  forbiddenOcr?: string[];
  requiredOcr?: string[];
  seriesScale?: boolean;
}): PlateQcFinding[] {
  if (!input.observation || input.observation.error) {
    return [{ id: `${input.shotId}-vision`, verdict: "needs_human", note: "Lokale beeldanalyse kon dit beeld niet betrouwbaar lezen." }];
  }
  const ocr = input.observation.ocr.join(" ").toLocaleLowerCase("nl");
  const humans = input.observation.humans.filter((box) => box.height > 0.12 && box.height < 1.4);
  const findings: PlateQcFinding[] = [];
  if (input.expectedHumans > 0 && humans.length === 0) {
    findings.push({ id: `${input.shotId}-people`, verdict: "fail", note: "Gevraagde personen zijn niet zichtbaar." });
  } else if (input.expectedHumans > 0 && humans.length < input.expectedHumans) {
    findings.push({ id: `${input.shotId}-people`, verdict: "needs_human", note: "Niet alle gevraagde personen zijn betrouwbaar geteld." });
  } else if (input.expectedHumans > 0 && humans.length > input.expectedHumans) {
    findings.push({ id: `${input.shotId}-people`, verdict: "fail", note: "Er staan meer personen in beeld dan het storyboard toelaat." });
  } else if (input.expectedHumans === 0 && humans.length > 0 && input.locationId && input.locationId !== "living-room") {
    findings.push({ id: `${input.shotId}-people`, verdict: "needs_human", note: "Er staan personen in een shot zonder vaste personages." });
  } else {
    findings.push({ id: `${input.shotId}-people`, verdict: "pass", note: "Het aantal zichtbare personen past bij de scène." });
  }
  if (input.expectedHumans > 0 && input.expectedHumans < 4 && humans.length >= 4) {
    findings.push({ id: `${input.shotId}-composition`, verdict: "fail", note: "De plaat toont een gezamenlijke groepscompositie terwijl het storyboard een andere scène vraagt." });
  }
  const tallest = humans.reduce((max, box) => Math.max(max, box.height), 0);
  if (input.seriesScale && humans.length > 0 && tallest < MINIATURE_HUMAN_HEIGHT) {
    findings.push({ id: `${input.shotId}-scale`, verdict: "fail", note: "Personages zijn te klein in beeld voor de goedgekeurde serieschaal." });
  } else if (input.seriesScale && humans.length > 0 && tallest < SERIES_HUMAN_HEIGHT) {
    findings.push({ id: `${input.shotId}-scale`, verdict: "needs_human", note: "De lichaamshoogte in beeld wijkt af van de goedgekeurde seriebeelden." });
  } else if (humans.length > 0) {
    findings.push({ id: `${input.shotId}-scale`, verdict: "needs_human", note: "Lichaamsverhoudingen blijven een aanvullende kijkcontrole." });
  }
  if (/\bchef\b/.test(ocr) && !/\bcheff\b/.test(ocr)) {
    findings.push({ id: `${input.shotId}-apron`, verdict: "fail", note: "Het schort toont CHEF in plaats van CHEFF." });
  }
  for (const word of input.forbiddenOcr ?? []) {
    if (ocr.includes(word.toLocaleLowerCase("nl"))) {
      findings.push({ id: `${input.shotId}-forbidden-text`, verdict: "fail", note: `Ongewenste tekst in beeld: ${word}` });
    }
  }
  for (const word of input.requiredOcr ?? []) {
    if (!ocr.includes(word.toLocaleLowerCase("nl"))) {
      findings.push({ id: `${input.shotId}-required-text`, verdict: "needs_human", note: `Vereiste tekst is niet betrouwbaar gelezen: ${word}` });
    }
  }
  if (input.locationId && input.locationId !== "living-room" && /woonkamer|living room|dennenboom|wiet/.test(ocr)) {
    findings.push({ id: `${input.shotId}-location-text`, verdict: "fail", note: "Tekst uit de vorige locatie staat in dit beeld." });
  }
  findings.push({
    id: `${input.shotId}-identity`,
    verdict: "needs_human",
    note: "Identiteit, kleding, aantallen producten en miniatuurindruk vragen nog beeldbeoordeling.",
  });
  findings.push({
    id: `${input.shotId}-spatial`,
    verdict: "needs_human",
    note: "Ruimtelijke doorsnijding van wand, vitrine of balie is niet automatisch als PASS gezet.",
  });
  return findings;
}

export function plateQcBlocksMotion(findings: PlateQcFinding[]): boolean {
  return findings.some((finding) => finding.verdict === "fail");
}
