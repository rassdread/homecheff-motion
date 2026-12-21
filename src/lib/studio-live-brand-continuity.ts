/**
 * Brand, facade and packaging protection for live productions.
 * Unreadable names never become an automatic pass.
 */

export type BrandQcVerdict = "pass" | "fail" | "uncertain" | "needs_human" | "not_run";

export type BrandQcFinding = {
  id: string;
  stage: "pre_production" | "pre_animation" | "post_animation" | "final_export";
  verdict: BrandQcVerdict;
  note: string;
};

export type ExpectedBrandMark = {
  id: string;
  text: string;
  aliases?: string[];
  kind: "company" | "logo" | "facade" | "packaging" | "product";
};

export const EPISODE_3_BRAND_MARKS: ExpectedBrandMark[] = [
  { id: "praxis", text: "Praxis", kind: "facade" },
  { id: "sweet-salt", text: "Sweet & Salt", aliases: ["Sweet&Salt", "Sweet and Salt"], kind: "company" },
  { id: "oliebollen", text: "Oliebollen", kind: "product" },
];

function normalize(value: string): string {
  return value.toLocaleLowerCase("nl").replace(/[^a-z0-9&]+/g, " ").trim();
}

export function inferExpectedBrandMarks(corpus: string, episode3 = false): ExpectedBrandMark[] {
  const text = corpus.toLocaleLowerCase("nl");
  const marks = EPISODE_3_BRAND_MARKS.filter((mark) => {
    if (episode3) return true;
    return text.includes(mark.text.toLocaleLowerCase("nl")) || (mark.aliases ?? []).some((alias) => text.includes(alias.toLocaleLowerCase("nl")));
  });
  return marks;
}

export function ocrContainsExpected(ocrText: string, mark: ExpectedBrandMark): boolean {
  const hay = normalize(ocrText);
  const needles = [mark.text, ...(mark.aliases ?? [])].map(normalize);
  return needles.some((needle) => needle.length > 0 && hay.includes(needle));
}

export function looksGarbledBrand(ocrText: string, mark: ExpectedBrandMark): boolean {
  const hay = normalize(ocrText).replace(/\s+/g, "");
  if (!hay) return false;
  if (mark.id === "praxis") {
    if (hay.includes("praxis")) return false;
    if (hay === "prax" || hay.endsWith("prax")) return false;
    return /praxt|praxtb|nioxer|praxtbe|praxi[^s]/.test(hay);
  }
  if (mark.id === "sweet-salt") {
    if (hay.includes("sweet") && hay.includes("salt")) return false;
    return /sweet|salt|sallt|sweat/.test(hay);
  }
  if (mark.id === "oliebollen") {
    if (hay.includes("oliebollen")) return false;
    return /oliebol|oliebole|oliebollen/.test(hay);
  }
  return false;
}

export function brandContinuityQc(input: {
  marks: ExpectedBrandMark[];
  ocrText?: string | null;
  ocrRan?: boolean;
  comparedToReference?: boolean | null;
  distortionDetected?: boolean | null;
  protectedOverlayApplied?: boolean | null;
  stage?: BrandQcFinding["stage"];
}): BrandQcFinding[] {
  const stage = input.stage ?? "final_export";
  if (!input.marks.length) {
    return [{ id: "brand-marks", stage, verdict: "pass", note: "Deze productie vraagt geen bewaakte bedrijfsnaam, gevel of verpakking." }];
  }
  const findings: BrandQcFinding[] = [];
  findings.push({
    id: "brand-reference-lock",
    stage: stage === "final_export" ? "pre_production" : stage,
    verdict: "needs_human",
    note: `Bewaakte merken: ${input.marks.map((mark) => mark.text).join(", ")}. Letters, logo en verpakking blijven een kijkcontrole tegen de goedgekeurde referentie.`,
  });
  if (!input.ocrRan) {
    findings.push({
      id: "brand-ocr",
      stage,
      verdict: "not_run",
      note: "OCR op verwachte bedrijfsnamen is niet uitgevoerd. Dat is geen goedkeuring.",
    });
    return findings;
  }
  const ocrText = (input.ocrText ?? "").trim();
  if (!ocrText) {
    findings.push({
      id: "brand-ocr",
      stage,
      verdict: "needs_human",
      note: "OCR las geen tekst. Onleesbare merknamen krijgen geen automatische goedkeuring.",
    });
  } else {
    for (const mark of input.marks) {
      if (looksGarbledBrand(ocrText, mark)) {
        findings.push({
          id: `brand-${mark.id}-spelling`,
          stage,
          verdict: "fail",
          note: `${mark.text} is beschadigd of verkeerd gespeld in de OCR-lezing.`,
        });
        continue;
      }
      if (!ocrContainsExpected(ocrText, mark)) {
        findings.push({
          id: `brand-${mark.id}-spelling`,
          stage,
          verdict: "needs_human",
          note: `${mark.text} is niet betrouwbaar gelezen. Onleesbare merknamen krijgen geen automatische goedkeuring.`,
        });
        continue;
      }
      findings.push({
        id: `brand-${mark.id}-spelling`,
        stage,
        verdict: "needs_human",
        note: `${mark.text} is in OCR gezien. Vorm, kleur en vervorming blijven een kijkcontrole.`,
      });
    }
  }
  if (input.comparedToReference !== true) {
    findings.push({
      id: "brand-reference-compare",
      stage,
      verdict: input.comparedToReference === false ? "fail" : "needs_human",
      note: "Visuele vergelijking met de goedgekeurde merkreferentie ontbreekt of is afgekeurd.",
    });
  } else {
    findings.push({
      id: "brand-reference-compare",
      stage,
      verdict: "needs_human",
      note: "Referentievergelijking is gedaan. Een mens blijft de eindcontrole.",
    });
  }
  if (input.distortionDetected === true) {
    findings.push({
      id: "brand-distortion",
      stage,
      verdict: "fail",
      note: "Merkletters of logo vervormen tijdens de animatie.",
    });
  } else if (input.distortionDetected !== false) {
    findings.push({
      id: "brand-distortion",
      stage,
      verdict: "needs_human",
      note: "Vervorming van merkletters tijdens beweging is nog niet uitgesloten.",
    });
  }
  if (input.protectedOverlayApplied) {
    findings.push({
      id: "brand-protected-overlay",
      stage,
      verdict: "needs_human",
      note: "Een beschermde tekst- of logolaag is geplaatst. Tracking en perspectief blijven een kijkcontrole.",
    });
  }
  return findings;
}

export function brandQcAllowsAutoPass(findings: BrandQcFinding[]): boolean {
  return findings.length > 0 && findings.every((finding) => finding.verdict === "pass");
}
