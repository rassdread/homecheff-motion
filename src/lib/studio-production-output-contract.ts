/**
 * What the existing image and Vidu multiframe providers can actually emit.
 * Vidu multiframe has no aspect parameter; duration per segment is 2–7 seconds.
 * OpenAI's portrait still for a 9:16 request is 1024×1536 (2:3).
 */

export const VIDU_MULTIFRAME_SEGMENT_MIN_SECONDS = 2;
export const VIDU_MULTIFRAME_SEGMENT_MAX_SECONDS = 7;

const INSTANT_TRANSITION_SECONDS = [3, 5, 8] as const;

export type ProductionOutputContract = {
  plannedSceneDurationSeconds: number[];
  plannedTotalSeconds: number;
  segmentCount: number;
  requestedSegmentSeconds: number;
  requestedTotalSeconds: number;
  maximumTotalSeconds: number;
  durationAchievable: boolean;
  requestedAspect: string;
  providerStillSize: string;
  providerStillAspect: string;
  viduMultiframeSendsAspect: false;
  aspectAchievable: boolean;
  achievable: boolean;
  blockers: string[];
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

export function assessProductionOutputContract(input: {
  sceneDurationsSeconds: number[];
  requestedAspect: string;
}): ProductionOutputContract {
  const plannedSceneDurationSeconds = input.sceneDurationsSeconds.map((value) =>
    Math.max(0, value)
  );
  const plannedTotalSeconds = plannedSceneDurationSeconds.reduce((sum, value) => sum + value, 0);
  const segmentCount = Math.max(0, plannedSceneDurationSeconds.length - 1);
  const segmentDurations = plannedSceneDurationSeconds.slice(0, segmentCount);
  const average =
    plannedSceneDurationSeconds.length > 0
      ? plannedTotalSeconds / plannedSceneDurationSeconds.length
      : 5;
  const requestedSegmentSeconds = snapSceneDurationToInstantTransition(average);
  const requestedTotalSeconds = segmentCount * requestedSegmentSeconds;
  const maximumTotalSeconds = segmentCount * VIDU_MULTIFRAME_SEGMENT_MAX_SECONDS;
  const still = providerStillForRequestedAspect(input.requestedAspect);
  const segmentsSurviveSnap =
    segmentDurations.length === 0 ||
    segmentDurations.every((value) => {
      const snapped = snapSceneDurationToInstantTransition(value);
      return snapped === Math.round(value) && snapped <= VIDU_MULTIFRAME_SEGMENT_MAX_SECONDS;
    });
  const durationAchievable =
    segmentsSurviveSnap && plannedTotalSeconds <= maximumTotalSeconds;
  const aspectAchievable = still.aspect === input.requestedAspect;
  const blockers: string[] = [];
  if (!durationAchievable) {
    blockers.push("DURATION_EXCEEDS_VIDU_MULTIFRAME");
  }
  if (
    plannedSceneDurationSeconds.some(
      (value) =>
        value > 0 &&
        !INSTANT_TRANSITION_SECONDS.includes(value as 3 | 5 | 8) &&
        snapSceneDurationToInstantTransition(value) !== value
    )
  ) {
    blockers.push("SCENE_DURATION_SNAPPED");
  }
  if (!aspectAchievable) {
    blockers.push("ASPECT_FOLLOWS_STILL");
  }
  return {
    plannedSceneDurationSeconds,
    plannedTotalSeconds,
    segmentCount,
    requestedSegmentSeconds,
    requestedTotalSeconds,
    maximumTotalSeconds,
    durationAchievable,
    requestedAspect: input.requestedAspect,
    providerStillSize: still.size,
    providerStillAspect: still.aspect,
    viduMultiframeSendsAspect: false,
    aspectAchievable,
    achievable: durationAchievable && aspectAchievable && !blockers.includes("SCENE_DURATION_SNAPPED"),
    blockers,
  };
}
