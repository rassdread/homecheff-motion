/**
 * What the existing image and Vidu multiframe providers can actually emit.
 * Vidu multiframe has no aspect parameter; duration per segment is 2–7 seconds.
 * OpenAI's portrait still for a 9:16 request is 1024×1536 (2:3).
 */

import {
  assessCastJoin,
  type CastContinuityJoin,
} from "@/lib/exact-frame-continuity";

export const VIDU_MULTIFRAME_SEGMENT_MIN_SECONDS = 2;
export const VIDU_MULTIFRAME_SEGMENT_MAX_SECONDS = 7;

export type ProductionOutputContract = {
  plannedSceneDurationSeconds: number[];
  plannedTotalSeconds: number;
  playableSeconds: number;
  endpointSeconds: number;
  segmentCount: number;
  requestedSegmentSeconds: number;
  requestedTotalSeconds: number;
  maximumTotalSeconds: number;
  compositeMaxSeconds: number;
  durationAchievable: boolean;
  requestedAspect: string;
  providerStillSize: string;
  providerStillAspect: string;
  viduMultiframeSendsAspect: false;
  aspectAchievable: boolean;
  verticalCrop: VerticalCropPlan | null;
  motion: CompositeMotionPlan;
  paidRenderAllowed: boolean;
  achievable: boolean;
  blockers: string[];
  continuityBlockedJoinIndexes: number[];
};

/** Same snap as the Motion handoff: only 3, 5 and 8 are kept. 6 becomes 5. */
export function snapSceneDurationToInstantTransition(seconds: number): 3 | 5 | 8 {
  const rounded = Math.round(seconds);
  if (rounded === 3 || rounded === 5 || rounded === 8) {
    return rounded;
  }
  if (rounded <= 4) {
    return 3;
  }
  if (rounded >= 7) {
    return 8;
  }
  return 5;
}

export function providerStillForRequestedAspect(aspect: string): {
  size: string;
  aspect: string;
} {
  if (aspect === "9:16") {
    return { size: "1024x1536", aspect: "2:3" };
  }
  if (aspect === "16:9") {
    return { size: "1536x1024", aspect: "16:9" };
  }
  return { size: "1024x1024", aspect: "1:1" };
}

export type CompositeMotionPlan = {
  operation: "none" | "multiframe" | "start_end";
  segmentCount: number;
  segmentSeconds: number[];
  totalSeconds: number;
  singleRequestMaxSeconds: number;
  compositeMaxSeconds: number;
  durationAchievable: boolean;
};

export type VerticalCropPlan = {
  sourceWidth: number;
  sourceHeight: number;
  cropWidth: number;
  cropHeight: number;
  sideLossPx: number;
};

function distributeSegmentSeconds(
  totalSeconds: number,
  segmentCount: number,
  minSeconds: number,
  maxSeconds: number
): number[] | null {
  if (segmentCount <= 0) {
    return totalSeconds === 0 ? [] : null;
  }
  if (totalSeconds < segmentCount * minSeconds || totalSeconds > segmentCount * maxSeconds) {
    return null;
  }
  const base = Math.floor(totalSeconds / segmentCount);
  let remainder = totalSeconds - base * segmentCount;
  const values = Array.from({ length: segmentCount }, () => base);
  for (let index = 0; index < values.length && remainder > 0; index += 1) {
    const room = maxSeconds - values[index]!;
    const add = Math.min(room, remainder);
    values[index] = values[index]! + add;
    remainder -= add;
  }
  if (remainder !== 0 || values.some((value) => value < minSeconds || value > maxSeconds)) {
    return null;
  }
  return values;
}

/** One Vidu call is not the production. Start-end clips already concat in Motion. */
export function planCompositeMotion(input: {
  keyframeCount: number;
  requestedDurationSeconds: number;
}): CompositeMotionPlan {
  const segmentCount = Math.max(0, Math.floor(input.keyframeCount) - 1);
  const requested = Math.max(0, Math.round(input.requestedDurationSeconds));
  const singleRequestMaxSeconds = segmentCount * VIDU_MULTIFRAME_SEGMENT_MAX_SECONDS;
  const compositeMaxSeconds = segmentCount * 16;
  const empty: CompositeMotionPlan = {
    operation: "none",
    segmentCount,
    segmentSeconds: [],
    totalSeconds: 0,
    singleRequestMaxSeconds,
    compositeMaxSeconds,
    durationAchievable: segmentCount === 0 && requested === 0,
  };
  if (segmentCount === 0) {
    return empty;
  }
  const multiframe = distributeSegmentSeconds(
    requested,
    segmentCount,
    VIDU_MULTIFRAME_SEGMENT_MIN_SECONDS,
    VIDU_MULTIFRAME_SEGMENT_MAX_SECONDS
  );
  if (multiframe) {
    return {
      operation: "multiframe",
      segmentCount,
      segmentSeconds: multiframe,
      totalSeconds: multiframe.reduce((sum, value) => sum + value, 0),
      singleRequestMaxSeconds,
      compositeMaxSeconds,
      durationAchievable: true,
    };
  }
  const startEnd = distributeSegmentSeconds(requested, segmentCount, 1, 16);
  if (startEnd) {
    return {
      operation: "start_end",
      segmentCount,
      segmentSeconds: startEnd,
      totalSeconds: startEnd.reduce((sum, value) => sum + value, 0),
      singleRequestMaxSeconds,
      compositeMaxSeconds,
      durationAchievable: true,
    };
  }
  return empty;
}

export function verticalCropForStill(input: {
  requestedAspect: string;
  stillWidth: number;
  stillHeight: number;
}): VerticalCropPlan | null {
  if (input.requestedAspect !== "9:16" || input.stillWidth <= 0 || input.stillHeight <= 0) {
    return null;
  }
  const cropWidth = Math.round(input.stillHeight * (9 / 16));
  if (cropWidth >= input.stillWidth) {
    return null;
  }
  return {
    sourceWidth: input.stillWidth,
    sourceHeight: input.stillHeight,
    cropWidth,
    cropHeight: input.stillHeight,
    sideLossPx: Math.round((input.stillWidth - cropWidth) / 2),
  };
}

export function assessProductionOutputContract(input: {
  sceneDurationsSeconds: number[];
  requestedAspect: string;
  requestedDurationSeconds?: number;
  safeCropConfirmed?: boolean;
  castContinuity?: Array<CastContinuityJoin | null>;
}): ProductionOutputContract {
  const plannedSceneDurationSeconds = input.sceneDurationsSeconds.map((value) =>
    Math.max(0, value)
  );
  const plannedTotalSeconds = plannedSceneDurationSeconds.reduce((sum, value) => sum + value, 0);
  const segmentCount = Math.max(0, plannedSceneDurationSeconds.length - 1);
  const playableSeconds = plannedSceneDurationSeconds
    .slice(0, segmentCount)
    .reduce((sum, value) => sum + value, 0);
  const endpointSeconds =
    plannedSceneDurationSeconds.length > 0
      ? plannedSceneDurationSeconds[plannedSceneDurationSeconds.length - 1]!
      : 0;
  const requestedTotalSeconds = input.requestedDurationSeconds ?? playableSeconds;
  const motion = planCompositeMotion({
    keyframeCount: plannedSceneDurationSeconds.length,
    requestedDurationSeconds: requestedTotalSeconds,
  });
  const still = providerStillForRequestedAspect(input.requestedAspect);
  const [stillWidth, stillHeight] = still.size.split("x").map((part) => Number(part));
  const verticalCrop = verticalCropForStill({
    requestedAspect: input.requestedAspect,
    stillWidth: stillWidth ?? 0,
    stillHeight: stillHeight ?? 0,
  });
  const aspectAchievable = still.aspect === input.requestedAspect;
  const continuityAssessments = (input.castContinuity ?? []).map((join) =>
    join ? assessCastJoin(join) : null
  );
  const continuityBlockedJoinIndexes = continuityAssessments.flatMap((assessment, index) =>
    assessment?.blocked ? [index] : []
  );
  const blockers: string[] = [];
  if (!motion.durationAchievable) {
    blockers.push("DURATION_EXCEEDS_COMPOSITE");
  }
  if (!aspectAchievable) {
    blockers.push(verticalCrop ? "ASPECT_REQUIRES_SAFE_CROP" : "ASPECT_FOLLOWS_STILL");
  }
  if (continuityAssessments.some((assessment) => assessment?.reason === "unexplained_reposition")) {
    blockers.push("CONTINUITY_REQUIRES_CUT");
  }
  if (continuityAssessments.some((assessment) => assessment?.reason === "unknown_position")) {
    blockers.push("CONTINUITY_POSITION_UNKNOWN");
  }
  const paidRenderAllowed =
    motion.durationAchievable &&
    (aspectAchievable || input.safeCropConfirmed === true) &&
    continuityBlockedJoinIndexes.length === 0;
  return {
    plannedSceneDurationSeconds,
    plannedTotalSeconds,
    playableSeconds,
    endpointSeconds,
    segmentCount,
    requestedSegmentSeconds: motion.segmentSeconds[0] ?? 0,
    requestedTotalSeconds: motion.durationAchievable ? motion.totalSeconds : requestedTotalSeconds,
    maximumTotalSeconds: motion.singleRequestMaxSeconds,
    compositeMaxSeconds: motion.compositeMaxSeconds,
    durationAchievable: motion.durationAchievable,
    requestedAspect: input.requestedAspect,
    providerStillSize: still.size,
    providerStillAspect: still.aspect,
    viduMultiframeSendsAspect: false,
    aspectAchievable,
    verticalCrop,
    motion,
    paidRenderAllowed,
    achievable: paidRenderAllowed,
    blockers,
    continuityBlockedJoinIndexes,
  };
}
