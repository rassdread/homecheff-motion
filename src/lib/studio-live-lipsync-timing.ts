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
