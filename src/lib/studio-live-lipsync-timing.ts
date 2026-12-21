/**
 * Objective lipsync timing checks for the final export.
 * Mouth presence alone is never a pass.
 */

type QcVerdict = "pass" | "fail" | "uncertain" | "needs_human" | "not_run";

type QcFinding = {
  id: string;
  stage: "pre_production" | "pre_animation" | "post_animation" | "post_lipsync" | "final_export" | "customer_experience";
  verdict: QcVerdict;
  note: string;
};

export const LIPSYNC_QC_FPS = 24;
export const LIPSYNC_MAX_FRAMES = 2;
export const LIPSYNC_MAX_OFFSET_MS = (LIPSYNC_MAX_FRAMES / LIPSYNC_QC_FPS) * 1000;

export type LipsyncTimingMeasurement = {
  shotId: string;
  speaker: string | null;
  plannedStartSeconds: number;
  measuredSpeechStartSeconds: number | null;
  mouthOnsetSeconds?: number | null;
  speechOnsetSeconds?: number | null;
};

export function audioOffsetMs(measurement: LipsyncTimingMeasurement): number | null {
  if (measurement.measuredSpeechStartSeconds == null) return null;
  return (measurement.measuredSpeechStartSeconds - measurement.plannedStartSeconds) * 1000;
}

export function mouthOffsetMs(measurement: LipsyncTimingMeasurement): number | null {
  if (measurement.mouthOnsetSeconds == null || measurement.speechOnsetSeconds == null) return null;
  return (measurement.mouthOnsetSeconds - measurement.speechOnsetSeconds) * 1000;
}

export function lipsyncTimingVerdict(offsetMs: number | null): QcVerdict {
  if (offsetMs == null || !Number.isFinite(offsetMs)) return "needs_human";
  return Math.abs(offsetMs) <= LIPSYNC_MAX_OFFSET_MS + 0.5 ? "pass" : "fail";
}

export function evaluateLipsyncTiming(measurement: LipsyncTimingMeasurement): QcFinding[] {
  const audioMs = audioOffsetMs(measurement);
  const mouthMs = mouthOffsetMs(measurement);
  const audioVerdict = lipsyncTimingVerdict(audioMs);
  const mouthVerdict = measurement.mouthOnsetSeconds == null ? "needs_human" : lipsyncTimingVerdict(mouthMs);
  return [
    {
      id: `${measurement.shotId}-audio-offset`,
      stage: "post_lipsync",
      verdict: audioVerdict,
      note: audioMs == null
        ? "Audio-offset is niet gemeten. Lipsync blijft UNVERIFIED."
        : `Audio-offset ${audioMs.toFixed(1)} ms tegen de geplande shotstart. Maximaal ${LIPSYNC_MAX_FRAMES} frames bij ${LIPSYNC_QC_FPS} fps.`,
    },
    {
      id: `${measurement.shotId}-mouth-offset`,
      stage: "post_lipsync",
      verdict: mouthVerdict,
      note: mouthMs == null
        ? "Mondtiming is niet objectief gemeten. Aanwezigheid van mondbeweging is geen goedkeuring."
        : `Mond-offset ${mouthMs.toFixed(1)} ms tegen de spraakinzet.`,
    },
  ];
}

export function lipsyncStatusFromFindings(findings: QcFinding[]): "PASS" | "FAIL" | "PARTIAL" | "UNVERIFIED" {
  if (!findings.length) return "UNVERIFIED";
  if (findings.some((finding) => finding.verdict === "fail")) return "FAIL";
  if (findings.every((finding) => finding.verdict === "pass")) return "PASS";
  if (findings.some((finding) => finding.verdict === "pass")) return "PARTIAL";
  return "UNVERIFIED";
}

export type VisemeReviewMeasurement = {
  shotId: string;
  speaker: string | null;
  audioOffsetMs?: number | null;
  visemeMatchReviewed?: boolean;
  visemeMatchOk?: boolean | null;
  exaggeratedMouth?: boolean | null;
  mouthClosedAfterSpeech?: boolean | null;
  listenerMouthMoved?: boolean | null;
  extraSpeechAfterLine?: boolean | null;
};

/**
 * Audio-offset or mouth onset is never enough for a lipsync pass.
 * Viseme match, mouth close, listener mouths and leftover speech stay human review
 * unless a reviewer explicitly recorded a fail.
 */
export function evaluateVisemeReview(measurement: VisemeReviewMeasurement): QcFinding[] {
  const findings: QcFinding[] = [];
  if (measurement.audioOffsetMs != null && Number.isFinite(measurement.audioOffsetMs)) {
    findings.push({
      id: `${measurement.shotId}-audio-offset-not-viseme`,
      stage: "post_lipsync",
      verdict: "needs_human",
      note: `Audio-offset ${measurement.audioOffsetMs.toFixed(1)} ms bewijst geen mondstand per klank.`,
    });
  }
  if (measurement.exaggeratedMouth === true) {
    findings.push({
      id: `${measurement.shotId}-exaggerated-mouth`,
      stage: "post_lipsync",
      verdict: "fail",
      note: "Overdreven of onnatuurlijke mondbeweging is afgekeurd.",
    });
  }
  if (measurement.listenerMouthMoved === true) {
    findings.push({
      id: `${measurement.shotId}-listener-mouth`,
      stage: "post_lipsync",
      verdict: "fail",
      note: "Een luisterend personage mag geen spraakmond krijgen.",
    });
  }
  if (measurement.extraSpeechAfterLine === true) {
    findings.push({
      id: `${measurement.shotId}-extra-speech`,
      stage: "post_lipsync",
      verdict: "fail",
      note: "Na de gesproken zin blijft de mond zichtbaar doorpraten.",
    });
  }
  if (measurement.mouthClosedAfterSpeech === false) {
    findings.push({
      id: `${measurement.shotId}-mouth-close`,
      stage: "post_lipsync",
      verdict: "fail",
      note: "De mond sluit niet na de laatste lettergreep.",
    });
  }
  const visemeVerdict: QcVerdict = measurement.visemeMatchReviewed && measurement.visemeMatchOk === false
    ? "fail"
    : "needs_human";
  findings.push({
    id: `${measurement.shotId}-viseme-match`,
    stage: "post_lipsync",
    verdict: visemeVerdict,
    note: visemeVerdict === "fail"
      ? "Mondstanden komen niet overeen met de uitgesproken klanken."
      : "Mondstanden per klank, stiltes en het sluiten van de mond blijven een kijkcontrole op normale en vertraagde snelheid. Audio-offset alleen is geen goedkeuring.",
  });
  return findings;
}
