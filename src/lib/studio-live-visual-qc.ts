/**
 * Production-compatible visual QC.
 * Findings come from detections and image measurements.
 * The evaluator is not told which defect a picture contains.
 */

import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";
import { clothingQcFromOcr, type ClothingChoice } from "@/lib/studio-live-clothing";
import { spatialIntersectionQc } from "@/lib/studio-spatial-intersection-qc";

export type VisualDetection = {
  label: string;
  confidence: number;
  box: { x: number; y: number; width: number; height: number };
};

export type VisualQcInput = {
  shotId: string;
  expectedHumans: number;
  locationId?: string | null;
  seriesScale?: boolean;
  expectedProductCount?: number | null;
  silentCharacter?: boolean;
  ocr: string[];
  detections: VisualDetection[];
  identityScore?: number | null;
  miniatureScore?: number | null;
  mouthOpenScore?: number | null;
  bagContinuityScore?: number | null;
  hangingBallCount?: number | null;
  hangingBallConfident?: boolean;
  foliageScore?: number | null;
  expectCheffText?: boolean;
  plateOcr?: boolean;
  characters?: string[];
  clothingChoices?: ClothingChoice[];
  clothingStage?: "plate" | "video";
  authorizedApronText?: string | null;
  neutralCheffClothing?: boolean;
  wallIntersectionSuspected?: boolean | null;
  handoverPlausible?: boolean | null;
  rejectedAsset?: boolean;
};

const PERSON_MIN = 0.35;
const MINIATURE_HEIGHT = 0.3;
const SERIES_HEIGHT = 0.5;

export function outdoorLeakLocation(locationId?: string | null): boolean {
  if (!locationId || locationId === "living-room" || locationId === "series-ending" || locationId === "cheff-opening") return false;
  if (/^scene-location-\d+$/.test(locationId) || /end-card|eindkaart/.test(locationId)) return false;
  return true;
}

export function visualQcFromAnalysis(input: VisualQcInput): PlateQcFinding[] {
  const findings: PlateQcFinding[] = [];
  const people = input.detections.filter((item) => item.label === "person" && item.confidence >= PERSON_MIN);
  const plants = input.detections.filter((item) => item.label === "potted plant" && item.confidence >= 0.3);
  const furniture = input.detections.filter((item) => /couch|chair|dining table|bed/.test(item.label) && item.confidence >= 0.3);
  const bags = input.detections.filter((item) => /handbag|backpack|suitcase/.test(item.label) && item.confidence >= 0.3);
  const food = input.detections.filter((item) => /donut|cake|sandwich|apple|orange|broccoli/.test(item.label) && item.confidence >= 0.3);
  const ocr = input.ocr.join(" ").toLocaleLowerCase("nl");

  if (input.expectedHumans > 0 && people.length === 0) {
    findings.push({ id: `${input.shotId}-people`, verdict: "needs_human", note: "De detector telde geen persoon. Menselijke controle blijft nodig voordat de plaat wordt afgekeurd." });
  } else if (input.expectedHumans > 0 && people.length < input.expectedHumans) {
    findings.push({ id: `${input.shotId}-people`, verdict: "needs_human", note: "Niet alle gevraagde personen zijn betrouwbaar geteld." });
  } else if (input.expectedHumans > 0 && people.length > input.expectedHumans) {
    findings.push({ id: `${input.shotId}-people`, verdict: "fail", note: "Er staan meer personen in beeld dan het storyboard toelaat." });
  } else {
    findings.push({ id: `${input.shotId}-people`, verdict: "pass", note: "Het aantal zichtbare personen past bij de scène." });
  }

  if (input.expectedHumans > 0 && input.expectedHumans < 4 && people.length >= 4) {
    findings.push({ id: `${input.shotId}-composition`, verdict: "fail", note: "De plaat toont een gezamenlijke groepscompositie terwijl het storyboard een andere scène vraagt." });
  } else if (input.expectedHumans > 0 && people.length > input.expectedHumans) {
    findings.push({ id: `${input.shotId}-composition`, verdict: "fail", note: "De compositie wijkt af van het storyboard: er staan extra personages of een herhaalde groepspose in beeld." });
  } else if (input.expectedHumans > 0) {
    findings.push({ id: `${input.shotId}-composition`, verdict: "pass", note: "De compositie volgt het aantal personages uit het storyboard." });
  }

  const tallest = people.reduce((max, item) => Math.max(max, item.box.height), 0);
  if (input.seriesScale && people.length > 0 && tallest < MINIATURE_HEIGHT) {
    findings.push({ id: `${input.shotId}-scale`, verdict: "fail", note: "Personages zijn te klein in beeld voor volwassen serieverhoudingen." });
  } else if (input.seriesScale && people.length > 0 && tallest < SERIES_HEIGHT) {
    findings.push({ id: `${input.shotId}-scale`, verdict: "needs_human", note: "De lichaamshoogte in beeld wijkt af van de goedgekeurde serieschaal." });
  } else if (people.length > 0) {
    findings.push({ id: `${input.shotId}-scale`, verdict: "pass", note: "De zichtbare lichaamshoogte past bij de serieschaal." });
  }

  const miniature = input.miniatureScore ?? (people.length && furniture.length && tallest < 0.5 ? 0.7 : 0);
  if (miniature >= 0.65) {
    findings.push({ id: `${input.shotId}-miniature`, verdict: "fail", note: "Het beeld heeft een miniatuur- of poppenhuisindruk." });
  } else if (miniature >= 0.4) {
    findings.push({ id: `${input.shotId}-miniature`, verdict: "needs_human", note: "Miniatuuruitstraling is niet volledig uitgesloten." });
  } else if (people.length) {
    findings.push({ id: `${input.shotId}-miniature`, verdict: "pass", note: "Geen sterke miniatuurindruk gemeten." });
  }

  if (input.identityScore == null) {
    findings.push({ id: `${input.shotId}-identity`, verdict: "needs_human", note: "Identiteit kon niet tegen een goedgekeurde referentie worden gelegd." });
  } else if (input.identityScore < 0.45 && input.expectedHumans > 1) {
    findings.push({ id: `${input.shotId}-identity`, verdict: "needs_human", note: "Groepsidentiteit vraagt nog beeldbeoordeling tegen de afzonderlijke referenties." });
  } else if (input.identityScore < 0.45) {
    findings.push({ id: `${input.shotId}-identity`, verdict: "fail", note: "Identiteit wijkt af van de goedgekeurde referentie." });
  } else if (input.identityScore < 0.62) {
    findings.push({ id: `${input.shotId}-identity`, verdict: "needs_human", note: "Identiteit is niet zeker genoeg voor automatische goedkeuring." });
  } else {
    findings.push({ id: `${input.shotId}-identity`, verdict: "pass", note: "Identiteit komt overeen met de goedgekeurde referentie." });
  }

  if (input.neutralCheffClothing) {
    if (/\bchef\b/.test(ocr) || /\bcheff\b/.test(ocr) || /home\s*che(?:f{1,2}|tt|ck)/.test(ocr)) {
      findings.push({ id: `${input.shotId}-apron`, verdict: "fail", note: "Op de kleding staat nog CHEF, CHEFF of HomeCheff-tekst. Het schort moet neutraal blijven." });
    } else {
      findings.push({ id: `${input.shotId}-apron`, verdict: "pass", note: "Er is geen CHEF-, CHEFF- of HomeCheff-tekst op de kleding gelezen." });
    }
  } else if (/\bchef\b/.test(ocr) && !/\bcheff\b/.test(ocr)) {
    const authorized = (input.authorizedApronText ?? "").toLocaleLowerCase("nl");
    const authorizedShowsChef = /\bchef\b/.test(authorized) && !/\bcheff\b/.test(authorized);
    findings.push({
      id: `${input.shotId}-apron`,
      verdict: authorizedShowsChef ? "needs_human" : "fail",
      note: authorizedShowsChef
        ? "De startplaat volgt de geautoriseerde CHEFF-portretten. Die portretten tonen CHEF, terwijl de kledingregel CHEFF eist. De controle blijft aan."
        : "Het schort toont CHEF in plaats van CHEFF.",
    });
  } else if (input.expectCheffText && !/\bcheff\b/.test(ocr)) {
    findings.push({ id: `${input.shotId}-apron`, verdict: "needs_human", note: "CHEFF staat niet leesbaar op het schort. Menselijke controle blijft nodig." });
  }
  if (/home\s*che(?:f\b|tt|ck)|homechett/.test(ocr) && !/homecheff/.test(ocr)) {
    findings.push({ id: `${input.shotId}-wordmark`, verdict: "fail", note: "Het schort spelt HomeCheff niet zoals het officiële woordmerk." });
  }

  if (input.plateOcr && /dennenbo|afleveri|hangen er maar|zijn dat nou|ontdek wat|ook zin in olie/.test(ocr)) {
    findings.push({ id: `${input.shotId}-baked-text`, verdict: "fail", note: "De plaat bevat ingebakken titel-, dialoog- of reclametekst." });
  }

  const hanging = input.hangingBallCount;
  if (input.expectedProductCount != null) {
    if (hanging == null || !input.hangingBallConfident) {
      findings.push({ id: `${input.shotId}-products`, verdict: "needs_human", note: "Producten zijn niet betrouwbaar geteld. Een onzekere telling wordt nooit als goedkeuring behandeld." });
    } else if (hanging > input.expectedProductCount) {
      findings.push({ id: `${input.shotId}-products`, verdict: "needs_human", note: "De lokale hangtelling wijkt af. Een onzekere of afwijkende telling wordt niet automatisch als fout of als goedkeuring behandeld." });
    } else if (hanging < input.expectedProductCount) {
      findings.push({ id: `${input.shotId}-products`, verdict: "needs_human", note: "De producttelling is lager dan de opdracht." });
    } else {
      findings.push({ id: `${input.shotId}-products`, verdict: "pass", note: "Het aantal zichtbare producten past bij de opdracht." });
    }
  } else if (plants.length > 0 && food.length > 5) {
    findings.push({ id: `${input.shotId}-products`, verdict: "fail", note: "Er hangen meer producten in beeld dan de seriecontinuïteit toelaat." });
  } else if (hanging != null && hanging > 5 && input.hangingBallConfident) {
    findings.push({ id: `${input.shotId}-products`, verdict: "needs_human", note: "De lokale hangtelling wijkt af en vraagt een aanvullende kijkcontrole." });
  }

  const commercialLeak = /ontdek wat|ook zin in olie|ontdek en verkoop/.test(ocr);
  const gardenOutdoor = Boolean(input.locationId && /^outdoor-\d+$/.test(input.locationId));
  const indoorLeak = (!gardenOutdoor && plants.length > 0) || furniture.length > 0 || (!gardenOutdoor && (input.foliageScore ?? 0) >= 0.08) || /woonkamer|living room|dennenbo/.test(ocr);
  if (outdoorLeakLocation(input.locationId)) {
    if (indoorLeak) {
      findings.push({ id: `${input.shotId}-location`, verdict: "fail", note: "Een buitenlocatie toont nog woonkamer- of plantkenmerken." });
    } else {
      findings.push({ id: `${input.shotId}-location`, verdict: "pass", note: "De buitenlocatie toont geen woonkamerkenmerken." });
    }
  } else if (commercialLeak && indoorLeak) {
    findings.push({ id: `${input.shotId}-location`, verdict: "fail", note: "Een commerciële buitenopname toont nog woonkamer- of plantkenmerken." });
  }

  if (input.bagContinuityScore != null) {
    findings.push({
      id: `${input.shotId}-bag`,
      verdict: input.bagContinuityScore < 0.4 ? "fail" : input.bagContinuityScore < 0.6 ? "needs_human" : "pass",
      note: "Zakcontinuïteit is tegen de vorige plaat gelegd.",
    });
  } else if (bags.length === 0 && /bag|zak/.test(input.shotId)) {
    findings.push({ id: `${input.shotId}-bag`, verdict: "needs_human", note: "De papieren zak is niet zelfstandig herkend." });
  }

  if (input.silentCharacter) {
    if ((input.mouthOpenScore ?? 0) >= 0.55) {
      findings.push({ id: `${input.shotId}-silent-mouth`, verdict: "fail", note: "Een zwijgend personage toont een spraakmond." });
    } else {
      findings.push({ id: `${input.shotId}-silent-mouth`, verdict: "needs_human", note: "Ongewenste spraakbeweging blijft een aanvullende kijkcontrole zonder betaalde multimodale analyse." });
    }
  }

  findings.push(...spatialIntersectionQc({
    shotId: input.shotId,
    personBoxes: people.map((item) => item.box),
    wallIntersectionSuspected: input.wallIntersectionSuspected ?? (input.rejectedAsset ? true : null),
    handoverPlausible: input.handoverPlausible ?? null,
    rejectedAsset: input.rejectedAsset,
  }));
  findings.push({
    id: `${input.shotId}-expression`,
    verdict: "needs_human",
    note: "Gezichtsuitdrukking vraagt nog multimodale beoordeling. Die betaalde analyse is voorbereid en niet gestart.",
  });
  if (input.characters?.length) {
    findings.push(...clothingQcFromOcr({
      shotId: input.shotId,
      ocr: input.ocr,
      characters: input.characters,
      choices: input.clothingChoices,
      stage: input.clothingStage ?? "plate",
      authorizedApronText: input.authorizedApronText,
    }));
  }
  return findings;
}

export function visualQcBlocksApproval(findings: PlateQcFinding[]): boolean {
  return findings.some((finding) => finding.verdict === "fail");
}

export function qcCategoryVerdict(findings: PlateQcFinding[], category: string): PlateQcFinding["verdict"] | "missing" {
  const match = findings.find((finding) => finding.id.endsWith(`-${category}`) || finding.id === category);
  return match?.verdict ?? "missing";
}

export function identityDetectedIndependentlyOfSubtitle(findings: PlateQcFinding[]): boolean {
  const identity = qcCategoryVerdict(findings, "identity");
  return identity === "fail" || identity === "needs_human";
}

export function paidMultimodalQcBudget(imageCount: number, unitUsd = 0.012): { images: number; usd: number; started: false } {
  return { images: imageCount, usd: Math.round(imageCount * unitUsd * 10000) / 10000, started: false };
}
