/**
 * Finish QC for commercials, volume, brand scale and short face glitches.
 * Uncertain picture checks stay needs_human. They never auto-pass.
 */

export type FinishQcVerdict = "pass" | "fail" | "uncertain" | "needs_human" | "not_run";

export type FinishQcFinding = {
  id: string;
  verdict: FinishQcVerdict;
  note: string;
};

export function overlappingWindowQc(kind: "text" | "voice", overlapCount: number): FinishQcFinding {
  if (overlapCount > 0) {
    return {
      id: `${kind}-overlap`,
      verdict: "fail",
      note: kind === "text"
        ? `${overlapCount} overlappende commerciële tekstkaarten.`
        : `${overlapCount} overlappende commerciële voice-overs.`,
    };
  }
  return {
    id: `${kind}-overlap`,
    verdict: "pass",
    note: kind === "text" ? "Geen overlappende commerciële tekstkaarten." : "Geen overlappende commerciële voice-overs.",
  };
}

export function abruptVolumeJumpQc(samples: Array<{ time: number; db: number }>, jumpDb = 12): FinishQcFinding {
  if (samples.length < 2) {
    return { id: "volume-jump", verdict: "not_run", note: "Volumecontrole is niet uitgevoerd." };
  }
  const jumps: string[] = [];
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1]!;
    const current = samples[index]!;
    if (Math.abs(current.db - previous.db) >= jumpDb && current.db > -45 && previous.db > -45) {
      jumps.push(`${current.time.toFixed(2)}s`);
    }
  }
  if (jumps.length) {
    return { id: "volume-jump", verdict: "fail", note: `Abrupte volumewissel rond ${jumps.slice(0, 4).join(", ")}.` };
  }
  return { id: "volume-jump", verdict: "needs_human", note: "Geen abrupte sprong gemeten. De mix blijft een luistertest." };
}

export function brandScaleQc(input: {
  observedLetterHeight: number | null;
  referenceLetterHeight: number | null;
  observedFacadeHeight: number | null;
  referenceFacadeHeight: number | null;
}): FinishQcFinding {
  if (!input.observedLetterHeight || !input.referenceLetterHeight || !input.observedFacadeHeight || !input.referenceFacadeHeight) {
    return { id: "brand-scale", verdict: "needs_human", note: "Merkschaal is niet volledig gemeten." };
  }
  const observed = input.observedLetterHeight / input.observedFacadeHeight;
  const reference = input.referenceLetterHeight / input.referenceFacadeHeight;
  if (observed < reference * 0.62) {
    return { id: "brand-scale", verdict: "fail", note: "Het logo is te klein of te plat ten opzichte van de goedgekeurde gevel." };
  }
  return { id: "brand-scale", verdict: "needs_human", note: "Merkschaal valt binnen de grove maat. Vorm en perspectief blijven kijkwerk." };
}

export function distortedLogoQc(input: { garbled?: boolean | null; leftoverFragments?: boolean | null; visibleMask?: boolean | null }): FinishQcFinding {
  if (input.garbled || input.leftoverFragments || input.visibleMask) {
    return { id: "brand-distortion-local", verdict: "fail", note: "Vervormde letters, restanten of zichtbare plakranden." };
  }
  if (input.garbled == null || input.leftoverFragments == null || input.visibleMask == null) {
    return { id: "brand-distortion-local", verdict: "needs_human", note: "Logo-vervorming is niet volledig uitgesloten." };
  }
  return { id: "brand-distortion-local", verdict: "needs_human", note: "Geen automatische merkgoedkeuring. De gevel blijft kijkwerk." };
}

export function brandContinuityAcrossScenesQc(heights: number[]): FinishQcFinding {
  const usable = heights.filter((value) => value > 0);
  if (usable.length < 2) {
    return { id: "brand-scene-continuity", verdict: "needs_human", note: "Merkcontinuïteit tussen scènes is niet volledig gemeten." };
  }
  const min = Math.min(...usable);
  const max = Math.max(...usable);
  if (max / min > 1.8) {
    return { id: "brand-scene-continuity", verdict: "fail", note: "Merkschaal verschilt te sterk tussen buitenshots." };
  }
  return { id: "brand-scene-continuity", verdict: "needs_human", note: "Merkschaal is vergelijkbaar. Letters blijven kijkwerk." };
}

export function shortFaceMotionQc(input: {
  durationSeconds: number | null;
  mouthJitter?: boolean | null;
  unnaturalExpression?: boolean | null;
}): FinishQcFinding {
  if (input.durationSeconds == null) {
    return { id: "face-motion", verdict: "not_run", note: "Korte gezichtsbeweging is niet gemeten." };
  }
  if (input.durationSeconds > 0 && input.durationSeconds <= 0.45 && (input.mouthJitter || input.unnaturalExpression)) {
    return { id: "face-motion", verdict: "fail", note: "Korte onnatuurlijke gezichtsbeweging gedetecteerd." };
  }
  return { id: "face-motion", verdict: "needs_human", note: "Korte gezichtsbeweging blijft kijkwerk. Geen automatische goedkeuring." };
}

export function finishQcAllowsAutoPass(findings: FinishQcFinding[]): boolean {
  return findings.length > 0 && findings.every((finding) => finding.verdict === "pass");
}
