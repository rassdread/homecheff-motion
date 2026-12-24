/**
 * QC on real produced files.
 * Proven failures, suspicions and unmeasured properties stay separate.
 * There is no automatic PASS without evidence from the files.
 */

import { brandSpellingFinding, pronunciationNeedsHuman } from "@/lib/studio-brand-spelling";

export type QcEvidenceKind = "proven_fail" | "suspicion" | "unmeasured" | "measured_ok";

export type QcVerificationLevel =
  | "SOFTWARE_VERIFIED"
  | "PROMPT_VERIFIED"
  | "PROVIDER_REQUEST_VERIFIED"
  | "MEDIA_VERIFIED"
  | "MANUAL_REVIEW_REQUIRED"
  | "PROVEN_FAIL"
  | "INCONCLUSIVE"
  | "UNMEASURED";

export type RealMediaQcFinding = {
  id: string;
  kind: QcEvidenceKind;
  note: string;
};

export type RealMediaQcReport = {
  findings: RealMediaQcFinding[];
  automaticPass: false | true;
  provenFails: number;
  unmeasured: number;
};

export function clothingContinuityFindings(input: {
  expectedHat?: boolean;
  expectedApron?: boolean;
  scenes: Array<{ id: string; hatVisible?: boolean | null; apronVisible?: boolean | null; garmentsNote?: string | null }>;
}): RealMediaQcFinding[] {
  const findings: RealMediaQcFinding[] = [];
  const measured = input.scenes.filter((scene) => scene.hatVisible != null || scene.apronVisible != null);
  if (!measured.length) {
    findings.push({ id: "clothing-unmeasured", kind: "unmeasured", note: "Kledingcontinuïteit is niet op pixels gemeten." });
    return findings;
  }
  for (const scene of measured) {
    if (input.expectedHat === true && scene.hatVisible === false) {
      findings.push({ id: `${scene.id}-hat`, kind: "proven_fail", note: `${scene.id} mist de vastgelegde hoed.` });
    }
    if (input.expectedApron === true && scene.apronVisible === false) {
      findings.push({ id: `${scene.id}-apron`, kind: "proven_fail", note: `${scene.id} mist het vastgelegde schort.` });
    }
  }
  const hats = measured.map((scene) => scene.hatVisible).filter((value): value is boolean => value != null);
  if (hats.length >= 2 && hats.some((value) => value !== hats[0])) {
    findings.push({ id: "hat-drift", kind: "proven_fail", note: "De hoed wisselt tussen scènes zonder klantinstructie." });
  }
  return findings;
}

export function logoFindings(input: { ocr: string[]; officialOverlayPresent?: boolean | null }): RealMediaQcFinding[] {
  const findings: RealMediaQcFinding[] = [];
  const text = input.ocr.join(" ");
  const spelling = brandSpellingFinding(text);
  if (spelling.verdict === "fail") {
    findings.push({ id: "logo-spelling", kind: "proven_fail", note: spelling.note });
  }
  if (/\bHomeChe\b/.test(text) && !/\bHomeCheff\b/.test(text)) {
    findings.push({ id: "logo-cropped", kind: "proven_fail", note: "De eindkaart toont HomeChe in plaats van HomeCheff." });
  }
  if (input.officialOverlayPresent === false) {
    findings.push({ id: "logo-invented", kind: "proven_fail", note: "Het officiële logo ontbreekt als grafische laag." });
  } else if (input.officialOverlayPresent == null) {
    findings.push({ id: "logo-overlay-unmeasured", kind: "unmeasured", note: "Of het officiële logo als laag is geplaatst, is niet gemeten." });
  } else {
    findings.push({ id: "logo-overlay", kind: "measured_ok", note: "Het officiële logo is als grafische laag aanwezig." });
  }
  return findings;
}

export function silentMouthFindings(input: {
  silent: boolean;
  mouthOpenAsIfSpeaking?: boolean | null;
}): RealMediaQcFinding[] {
  if (!input.silent) return [];
  if (input.mouthOpenAsIfSpeaking == null) {
    return [{ id: "silent-mouth-unmeasured", kind: "unmeasured", note: "Mondbeweging tijdens stilte is niet gemeten." }];
  }
  if (input.mouthOpenAsIfSpeaking) {
    return [{ id: "silent-mouth", kind: "proven_fail", note: "Tijdens een stille scène is een sprekende mond zichtbaar." }];
  }
  return [{ id: "silent-mouth", kind: "measured_ok", note: "Op de gemeten stille frames blijft de mond dicht." }];
}

export function softwarePassIsNotMediaPass(softwarePassed: boolean, mediaMeasured: boolean): QcVerificationLevel {
  if (!mediaMeasured) return softwarePassed ? "SOFTWARE_VERIFIED" : "INCONCLUSIVE";
  return "MEDIA_VERIFIED";
}

export function lipsyncMeasurementStatus(input: {
  audioPresent?: boolean;
  mouthFramesPresent?: boolean;
  offsetMs?: number | null;
}): { status: "UNMEASURED" | "INCONCLUSIVE" | "MEASURED"; offsetMs: number | null; reason: string } {
  if (!input.audioPresent || !input.mouthFramesPresent) {
    return {
      status: "UNMEASURED",
      offsetMs: null,
      reason: "Lipsync-offset vraagt audiostart, spraaksegmenten en mondframes. Die meting is in deze fase niet uitgevoerd.",
    };
  }
  if (input.offsetMs == null) {
    return { status: "INCONCLUSIVE", offsetMs: null, reason: "Audio en frames zijn aanwezig, maar de offset kon niet betrouwbaar worden berekend." };
  }
  return { status: "MEASURED", offsetMs: input.offsetMs, reason: `Gemeten offset ${input.offsetMs} ms.` };
}

export function lipsyncFindings(input: {
  offsetMs?: number | null;
  measured: boolean;
}): RealMediaQcFinding[] {
  if (!input.measured || input.offsetMs == null) {
    return [{ id: "lipsync-unmeasured", kind: "unmeasured", note: "Lipsync-offset is niet op audio en mondframes gemeten." }];
  }
  if (Math.abs(input.offsetMs) > 120) {
    return [{ id: "lipsync-offset", kind: "proven_fail", note: `Lipsync wijkt ${input.offsetMs} ms af.` }];
  }
  return [{ id: "lipsync-offset", kind: "measured_ok", note: `Lipsync-offset ${input.offsetMs} ms valt binnen 120 ms.` }];
}

export function subtitleFindings(input: { srt: string; scriptLines: string[] }): RealMediaQcFinding[] {
  const findings: RealMediaQcFinding[] = [];
  const spelling = brandSpellingFinding(input.srt);
  if (spelling.verdict === "fail") findings.push({ id: "subtitle-spelling", kind: "proven_fail", note: spelling.note });
  for (const line of input.scriptLines) {
    if (line && !input.srt.includes(line)) {
      findings.push({ id: "subtitle-missing", kind: "proven_fail", note: `Ondertitel mist de scriptregel: ${line}` });
    }
  }
  if (!findings.length) findings.push({ id: "subtitle-script", kind: "measured_ok", note: "Ondertitels volgen het script, inclusief HomeCheff." });
  return findings;
}

export function exportQualityFindings(input: {
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  audioMeanDb?: number | null;
}): RealMediaQcFinding[] {
  const findings: RealMediaQcFinding[] = [];
  if (input.width == null || input.height == null || input.durationSeconds == null) {
    findings.push({ id: "export-unmeasured", kind: "unmeasured", note: "Exportformaat of duur is niet gemeten." });
    return findings;
  }
  if (input.width !== 1080 || input.height !== 1920) {
    findings.push({ id: "export-size", kind: "proven_fail", note: `Export is ${input.width}×${input.height}, verwacht 1080×1920.` });
  } else {
    findings.push({ id: "export-size", kind: "measured_ok", note: "Export is 1080×1920." });
  }
  if (input.durationSeconds < 10 || input.durationSeconds > 16) {
    findings.push({ id: "export-duration", kind: "suspicion", note: `Duur ${input.durationSeconds}s valt buiten de gevraagde 10–15 s commercial.` });
  }
  if (input.audioMeanDb == null) {
    findings.push({ id: "audio-unmeasured", kind: "unmeasured", note: "Audioniveau is niet gemeten." });
  }
  return findings;
}

export function assembleRealMediaQc(findings: RealMediaQcFinding[]): RealMediaQcReport {
  const provenFails = findings.filter((finding) => finding.kind === "proven_fail").length;
  const unmeasured = findings.filter((finding) => finding.kind === "unmeasured").length;
  const measuredOk = findings.filter((finding) => finding.kind === "measured_ok").length;
  return {
    findings,
    automaticPass: provenFails === 0 && unmeasured === 0 && measuredOk > 0 && findings.every((finding) => finding.kind === "measured_ok"),
    provenFails,
    unmeasured,
  };
}

export function certify573bRegression(input: {
  version: 2 | 4;
  ocrByScene: Record<string, string[]>;
  silentMouthOpen?: boolean | null;
  officialOverlayPresent?: boolean | null;
  srt: string;
  width: number;
  height: number;
  durationSeconds: number;
  audioMeanDb: number;
  transcript?: string | null;
}): RealMediaQcReport {
  const findings: RealMediaQcFinding[] = [
    ...clothingContinuityFindings({
      expectedHat: true,
      expectedApron: true,
      scenes: [
        { id: "scene-1", hatVisible: true, apronVisible: true },
        { id: "scene-2", hatVisible: false, apronVisible: true },
        { id: "scene-3", hatVisible: input.version === 4, apronVisible: input.version === 4 },
      ],
    }),
    ...logoFindings({ ocr: Object.values(input.ocrByScene).flat(), officialOverlayPresent: input.officialOverlayPresent }),
    ...silentMouthFindings({ silent: true, mouthOpenAsIfSpeaking: input.silentMouthOpen }),
    ...lipsyncFindings({ measured: false }),
    ...subtitleFindings({ srt: input.srt, scriptLines: ["Dit komt vers uit eigen tuin.", "HomeCheff brengt het naar jouw keuken."] }),
    ...exportQualityFindings({
      width: input.width,
      height: input.height,
      durationSeconds: input.durationSeconds,
      audioMeanDb: input.audioMeanDb,
    }),
  ];
  const pronunciation = pronunciationNeedsHuman({
    script: "HomeCheff brengt het naar jouw keuken.",
    transcript: input.transcript,
  });
  findings.push({ id: "pronunciation", kind: "unmeasured", note: pronunciation.note });
  return assembleRealMediaQc(findings);
}
