/**
 * One mouth package per character pose family.
 * A new shot in the same pose does not order another 84 HC set.
 */

import { cheffMouthPreparationQuote } from "@/server/facial/preparation-cost";
import type { FacePose } from "@/server/facial/facial-rig";

export type MouthPackage = {
  characterId: string;
  poseFamily: FacePose;
  shapes: readonly ["A", "B", "C", "D", "E", "F", "X"];
  optionalShapesOmitted: readonly ["G", "H"];
  ceilingHc: number;
  extraShotHc: number;
  warpToCompatiblePoseHc: number;
};

export function cheffMouthPackage(): MouthPackage {
  const quote = cheffMouthPreparationQuote();
  return {
    characterId: "cheff",
    poseFamily: "threeQuarterLeft",
    shapes: ["A", "B", "C", "D", "E", "F", "X"],
    optionalShapesOmitted: ["G", "H"],
    ceilingHc: quote.separateImageCeilingHc,
    extraShotHc: 0,
    warpToCompatiblePoseHc: 0,
  };
}

export function preparationHcForShot(input: {
  packageReady: boolean;
  pose: FacePose;
  packagePose: FacePose;
  warpReady: boolean;
}): number {
  if (input.pose === input.packagePose && input.packageReady) return 0;
  if (input.packageReady && input.warpReady) return 0;
  if (input.pose !== input.packagePose && !input.warpReady) {
    return cheffMouthPreparationQuote().separateImageCeilingHc;
  }
  return input.packageReady ? 0 : cheffMouthPreparationQuote().separateImageCeilingHc;
}
