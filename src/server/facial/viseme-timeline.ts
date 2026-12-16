/**
 * Audio-driven viseme timeline.
 * The 350 ms speaking cycle is not a driver here. Volume is not a driver here.
 * Short A closures stay closed. Expression is a separate track.
 */

import { rhubarbShapeSpec, type RhubarbShape, isRhubarbShape } from "@/server/facial/rhubarb-shapes";

export type RhubarbCue = {
  start: number;
  end: number;
  value: RhubarbShape;
};

export type ExpressionBeat = {
  start: number;
  end: number;
  expressionId: string;
  intensity: number;
};

export type VisemeSample = {
  timeSeconds: number;
  viseme: RhubarbShape;
  openness: number;
  rounded: number;
  jaw: number;
  lipClosure: boolean;
  /** Next shape influencing this frame. Null when the cue stands alone. */
  blendToward: RhubarbShape | null;
  blendWeight: number;
  speaking: boolean;
  listening: boolean;
  expressionId: string | null;
  expressionIntensity: number;
};

const ANTICIPATION_SECONDS = 0.04;
const COARTICULATION_SECONDS = 0.03;
const OPENNESS_JUMP = 0.4;

export function parseRhubarbCues(cues: Array<{ start: number; end: number; value: string }>): RhubarbCue[] {
  return cues.map((cue) => {
    if (!isRhubarbShape(cue.value)) {
      throw new Error(`Unknown Rhubarb shape: ${cue.value}`);
    }
    if (!(cue.end > cue.start)) {
      throw new Error(`Rhubarb cue must advance: ${cue.value}`);
    }
    return { start: cue.start, end: cue.end, value: cue.value };
  });
}

export function cueAt(cues: RhubarbCue[], timeSeconds: number): RhubarbCue | null {
  return cues.find((cue) => timeSeconds >= cue.start && timeSeconds < cue.end) ?? null;
}

function lerp(from: number, to: number, weight: number): number {
  return from + (to - from) * weight;
}

/**
 * Samples the recognizer cues.
 * A stays closed for its whole cue, including an 80 ms M.
 * Other shapes may lean toward the next shape just before the boundary.
 */
function sampleTimes(durationSeconds: number, framesPerSecond: number, cues: RhubarbCue[]): number[] {
  const times = new Set<number>();
  const frameCount = Math.ceil(durationSeconds * framesPerSecond);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = Math.min(durationSeconds - 0.0001, frame / framesPerSecond);
    times.add(Math.round(time * 1000) / 1000);
  }
  const frameSeconds = 1 / framesPerSecond;
  for (const cue of cues) {
    if (cue.end - cue.start < frameSeconds) {
      times.add(Math.round(((cue.start + cue.end) / 2) * 1000) / 1000);
    }
  }
  return [...times].sort((a, b) => a - b);
}

export function buildVisemeTimeline(input: {
  cues: RhubarbCue[];
  durationSeconds: number;
  framesPerSecond: number;
  expressions?: ExpressionBeat[];
}): VisemeSample[] {
  const samples: VisemeSample[] = [];
  const speech = input.cues.filter((cue) => cue.value !== "X");
  const speechStart = speech[0]?.start ?? input.durationSeconds;
  const speechEnd = speech.length ? Math.max(...speech.map((cue) => cue.end)) : 0;

  for (const time of sampleTimes(input.durationSeconds, input.framesPerSecond, input.cues)) {
    const cue = cueAt(input.cues, time);
    const viseme: RhubarbShape = cue?.value ?? "X";
    const spec = rhubarbShapeSpec(viseme);
    const next = input.cues.find((item) => item.start >= (cue?.end ?? time));
    let openness = spec.openness;
    let rounded = spec.rounded;
    let blendToward: RhubarbShape | null = null;
    let blendWeight = 0;
    const closure = spec.lipClosure;

    if (next && !closure) {
      const untilNext = next.start - time;
      const nextSpec = rhubarbShapeSpec(next.value);
      if (untilNext <= ANTICIPATION_SECONDS && untilNext > 0 && next.value !== viseme) {
        blendToward = next.value;
        blendWeight = 0.35;
        openness = lerp(openness, nextSpec.openness, blendWeight);
        rounded = lerp(rounded, nextSpec.rounded, blendWeight);
      } else if (
        untilNext <= COARTICULATION_SECONDS &&
        untilNext > 0 &&
        Math.abs(nextSpec.openness - spec.openness) > OPENNESS_JUMP
      ) {
        blendToward = next.value;
        blendWeight = 0.5;
        openness = lerp(openness, nextSpec.openness, blendWeight);
        rounded = lerp(rounded, nextSpec.rounded, blendWeight);
      }
    }

    const expression = (input.expressions ?? []).find((beat) => time >= beat.start && time < beat.end) ?? null;
    const speaking = viseme !== "X";
    const listening = !speaking && time >= speechStart && time < speechEnd;

    samples.push({
      timeSeconds: Math.round(time * 1000) / 1000,
      viseme,
      openness: closure ? 0 : openness,
      rounded: closure ? spec.rounded : rounded,
      jaw: closure ? 0 : openness,
      lipClosure: closure,
      blendToward,
      blendWeight: closure ? 0 : blendWeight,
      speaking,
      listening,
      expressionId: expression?.expressionId ?? null,
      expressionIntensity: expression?.intensity ?? 0,
    });
  }

  return samples;
}

export function samplesForShape(samples: VisemeSample[], shape: RhubarbShape): VisemeSample[] {
  return samples.filter((sample) => sample.viseme === shape);
}
