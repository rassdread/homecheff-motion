/**
 * Pre-lipsync audio checks.
 * A clean offset later is not a substitute for a usable source recording.
 */

import type { QcFinding, QcVerdict } from "@/lib/studio-live-qc";

export type PreLipsyncAudioMeasurement = {
  shotId: string;
  speaker: string | null;
  expectedVoiceId: string | null;
  measuredVoiceId?: string | null;
  durationSeconds?: number | null;
  shotSeconds?: number | null;
  peakDb?: number | null;
  noiseFloorDb?: number | null;
  clipped?: boolean | null;
  extraVoiceHeard?: boolean | null;
  musicHeard?: boolean | null;
  truncatedWord?: boolean | null;
  pronunciationOk?: boolean | null;
};

function finding(shotId: string, id: string, verdict: QcVerdict, note: string): QcFinding {
  return { id: `${shotId}-${id}`, stage: "pre_animation", verdict, note };
}

export function preLipsyncAudioQc(measurement: PreLipsyncAudioMeasurement): QcFinding[] {
  const findings: QcFinding[] = [];
  if (measurement.clipped === true || (measurement.peakDb != null && measurement.peakDb > -0.3)) {
    findings.push(finding(measurement.shotId, "audio-clip", "fail", "De bronopname clipt. Lipsync start niet op een vervormde piek."));
  }
  if (measurement.noiseFloorDb != null && measurement.noiseFloorDb > -42) {
    findings.push(finding(measurement.shotId, "audio-noise", "fail", "Achtergrondruis of brom is te hoog voor lipsync."));
  } else if (measurement.noiseFloorDb == null) {
    findings.push(finding(measurement.shotId, "audio-noise", "needs_human", "Ruisvloer is niet gemeten. Stilte alleen is geen schone opname."));
  }
  if (measurement.extraVoiceHeard === true) {
    findings.push(finding(measurement.shotId, "audio-extra-voice", "fail", "Er is een tweede stem of bijgeluid hoorbaar."));
  }
  if (measurement.musicHeard === true) {
    findings.push(finding(measurement.shotId, "audio-music", "fail", "De bron voor lipsync mag geen muziek bevatten."));
  }
  if (measurement.truncatedWord === true) {
    findings.push(finding(measurement.shotId, "audio-truncated", "fail", "Een woord is afgebroken."));
  }
  if (measurement.pronunciationOk === false) {
    findings.push(finding(measurement.shotId, "audio-pronunciation", "fail", "De uitspraak is afgekeurd."));
  } else if (measurement.pronunciationOk == null) {
    findings.push(finding(measurement.shotId, "audio-pronunciation", "needs_human", "Uitspraak en accent blijven een luistercontrole."));
  }
  if (measurement.expectedVoiceId && measurement.measuredVoiceId && measurement.expectedVoiceId !== measurement.measuredVoiceId) {
    findings.push(finding(measurement.shotId, "audio-identity", "fail", "De gemeten stem hoort niet bij de bedoelde spreker."));
  } else if (measurement.expectedVoiceId && !measurement.measuredVoiceId) {
    findings.push(finding(measurement.shotId, "audio-identity", "needs_human", "Stemidentiteit is niet objectief bevestigd."));
  }
  if (
    measurement.durationSeconds != null
    && measurement.shotSeconds != null
    && measurement.durationSeconds > measurement.shotSeconds + 0.12
  ) {
    findings.push(finding(measurement.shotId, "audio-length", "fail", "De spraak is langer dan het shot. AAC-padding of een te krap shot moet eerst lokaal worden opgelost."));
  }
  if (!findings.length) {
    findings.push(finding(measurement.shotId, "audio-pre-lipsync", "needs_human", "Bronaudio is bruikbaar genoeg om te beluisteren. Automatische goedkeuring volgt niet uit één meting."));
  }
  return findings;
}

export function audioQcBlocksLipsync(findings: QcFinding[]): boolean {
  return findings.some((item) => item.verdict === "fail");
}
