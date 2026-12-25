/**
 * CHEFF apron branding compared with authorized portraits and the official HomeCheff wordmark.
 * Image generators must not redesign the brand name. QC stays on.
 */

export const AUTHORIZED_CHEFF_APRON_ROLE = "CHEF";
export const WARDROBE_CHEFF_APRON_ROLE = "CHEFF";
export const OFFICIAL_HOMECHEFF_WORDMARK = "HomeCheff";

export type BrandTextReading = {
  homecheff: boolean;
  misspelledHomecheff: boolean;
  roleChef: boolean;
  roleCheff: boolean;
  raw: string;
};

export function readBrandText(value: string | null | undefined): BrandTextReading {
  const raw = (value ?? "").replace(/\s+/g, " ").trim();
  const folded = raw.toLocaleLowerCase("nl");
  const misspelledHomecheff = /home\s*che(?:f{1}|t+|c?k)|homechett|homechef\b/.test(folded) && !/homecheff/.test(folded);
  return {
    raw,
    homecheff: /home\s*cheff/.test(folded),
    misspelledHomecheff,
    roleChef: /\bchef\b/.test(folded),
    roleCheff: /\bcheff\b/.test(folded),
  };
}

export function authorizedApronRole(referenceText: string | null | undefined): "CHEF" | "CHEFF" | null {
  const reading = readBrandText(referenceText);
  if (reading.roleCheff) return "CHEFF";
  if (reading.roleChef) return "CHEF";
  return null;
}

export type BrandQcFinding = {
  id: string;
  verdict: "pass" | "fail" | "needs_human";
  note: string;
};

export function cheffApronBrandFindings(input: {
  shotId: string;
  plateText: string | null | undefined;
  authorizedReferenceText?: string | null;
}): BrandQcFinding[] {
  const plate = readBrandText(input.plateText);
  const authorizedRole = authorizedApronRole(input.authorizedReferenceText) ?? (
    input.authorizedReferenceText ? null : WARDROBE_CHEFF_APRON_ROLE
  );
  const findings: BrandQcFinding[] = [];
  if (plate.misspelledHomecheff || (plate.raw && /home/i.test(plate.raw) && !plate.homecheff)) {
    findings.push({
      id: `${input.shotId}-wordmark`,
      verdict: "fail",
      note: "Het schort spelt HomeCheff niet zoals het officiële woordmerk.",
    });
  }
  if (plate.roleCheff && authorizedRole === "CHEF") {
    findings.push({
      id: `${input.shotId}-apron`,
      verdict: "fail",
      note: "Het schort wijkt af van de geautoriseerde CHEFF-portretten.",
    });
  } else if (plate.roleChef && !plate.roleCheff && authorizedRole === "CHEFF") {
    findings.push({
      id: `${input.shotId}-apron`,
      verdict: "fail",
      note: "Het schort toont CHEF in plaats van CHEFF.",
    });
  } else if (plate.roleChef && !plate.roleCheff && authorizedRole === "CHEF") {
    findings.push({
      id: `${input.shotId}-apron`,
      verdict: "needs_human",
      note: "De startplaat volgt de geautoriseerde CHEFF-portretten. Die portretten tonen CHEF, terwijl de kledingregel CHEFF eist. De controle blijft aan.",
    });
  } else if (!plate.roleChef && !plate.roleCheff && plate.raw) {
    findings.push({
      id: `${input.shotId}-apron`,
      verdict: "needs_human",
      note: "Schorttekst is niet betrouwbaar gelezen. Menselijke controle blijft nodig.",
    });
  }
  return findings;
}

export function brandRepairChatReply(input: {
  plateText: string;
  authorizedReferenceText: string;
  localRepairPossible: boolean;
  paidRegenHc: number | null;
}): string {
  const plate = readBrandText(input.plateText);
  const authorized = readBrandText(input.authorizedReferenceText);
  const fault = plate.misspelledHomecheff
    ? "Op de startplaat is HomeCheff niet goed gespeld."
    : plate.roleChef && !plate.roleCheff
      ? "De controle las CHEF op het schort."
      : "De merktekst op de startplaat is afgekeurd.";
  const cause = authorized.roleChef && !authorized.roleCheff
    ? "De geautoriseerde CHEFF-portretten tonen zelf HomeCheff en CHEF. De generator heeft die referentie gevolgd, terwijl de kledingregel CHEFF eist."
    : "De merkbeveiliging heeft de afwijking gezien, maar de generator mocht de merknaam niet zelf opnieuw tekenen.";
  const local = input.localRepairPossible
    ? "Lokaal herstel is mogelijk: de bestaande startplaat blijft staan en de officiële HomeCheff- en portretletters worden als grafische laag geplaatst."
    : "Betrouwbare plaatsing op bewegende kleding is niet zeker. Dan blijft de kleding neutraal en komt de juiste HomeCheff-branding als aparte grafische laag.";
  const cost = input.paidRegenHc == null
    ? "Een nieuwe betaalde beeldgeneratie start alleen na jouw toestemming. De catalogusprijs voor 1080p blijft ongeprijsd en is geen nul."
    : `Een nieuwe betaalde beeldgeneratie kost ${input.paidRegenHc} HC en start alleen na jouw toestemming.`;
  return `${fault} ${cause} ${local} Lokaal herstel kost 0 HC. ${cost} De kwaliteitscontrole blijft aan.`;
}

export function transformationClipCostEstimate(): {
  previousKnownUsd: number;
  reuseStartPlate: true;
  endPlateCeilingUsd: number;
  visionUsd: number;
  motionUsd: number;
  worstCaseUsd: number;
  remainingMediaUsd: number;
  catalogHc1080p: null;
  chargeHc: false;
} {
  const previousKnownUsd = 0.165123;
  const endPlateCeilingUsd = 0.25;
  const visionUsd = 0.012;
  const motionUsd = 0.325;
  const worstCaseUsd = Math.round((endPlateCeilingUsd + visionUsd + motionUsd) * 1_000_000) / 1_000_000;
  return {
    previousKnownUsd,
    reuseStartPlate: true,
    endPlateCeilingUsd,
    visionUsd,
    motionUsd,
    worstCaseUsd,
    remainingMediaUsd: Math.round((2.5 - (previousKnownUsd - 0.139252)) * 1_000_000) / 1_000_000,
    catalogHc1080p: null,
    chargeHc: false,
  };
}

export function confirmFilmDurationReply(): string {
  return "De filmkeuze blijft ongeveer 45 seconden: CHEFF transformeert eerst, RASTA en DESIGNER blijven mascottes, Eva legt het affiliateprogramma uit, en de CTA is Ontdek het affiliateprogramma. Bevestig je die 45 seconden voordat een volledige productie start? De opening blijft eerst een aparte proef. Er start nu geen betaalde generatie.";
}

export function neutralCheffClothingFindings(input: {
  shotId: string;
  text: string | null | undefined;
}): BrandQcFinding[] {
  const reading = readBrandText(input.text);
  const folded = (input.text ?? "").toLocaleLowerCase("nl");
  if (reading.roleChef || reading.roleCheff || reading.homecheff || reading.misspelledHomecheff || /home\s*chef/.test(folded)) {
    return [{
      id: `${input.shotId}-neutral-clothing`,
      verdict: "fail",
      note: "Op de kleding staat nog CHEF, CHEFF of HomeCheff-tekst. Het schort moet neutraal blijven.",
    }];
  }
  return [{
    id: `${input.shotId}-neutral-clothing`,
    verdict: "pass",
    note: "Er is geen CHEF-, CHEFF- of HomeCheff-tekst op de kleding gelezen.",
  }];
}
