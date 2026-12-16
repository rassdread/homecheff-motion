/**
 * Picks the references a shot actually needs.
 * Vidu image-to-video receives one prepared image. Extra URLs in prompt text are not image inputs.
 * Reference-to-video stays disabled.
 */

import type { RankedReference } from "@/lib/studio-2-reference-selection";

export type ShotPose =
  | "front"
  | "threeQuarterLeft"
  | "threeQuarterRight"
  | "profileLeft"
  | "profileRight"
  | "rear"
  | "fullBody";

const POSE_PATTERN: Record<ShotPose, RegExp> = {
  front: /front|voor/i,
  threeQuarterLeft: /driekwart links|three-quarter left|3\/4 left/i,
  threeQuarterRight: /driekwart rechts|three-quarter right|3\/4 right/i,
  profileLeft: /profiel links|left profile/i,
  profileRight: /profiel rechts|right profile/i,
  rear: /achter|rear|back view/i,
  fullBody: /volledige|full body|hele lichaam/i,
};

function isPlaceOrProduct(label: string): boolean {
  return /stadion|stadium|product|achtergrond|background|tuin|garden/i.test(label);
}

export function selectShotReferences(input: {
  pose: ShotPose;
  references: RankedReference[];
  outfitLabel?: string;
  preparedImageUrl?: string | null;
}): {
  sceneImages: RankedReference[];
  viduImageToVideo: string[];
  viduReferenceToVideo: "disabled";
  promptOnlyUrlsAreNotImageInputs: true;
} {
  const posePattern = POSE_PATTERN[input.pose];
  const sceneImages = input.references.filter((ref) => {
    if (isPlaceOrProduct(ref.label)) return false;
    if (ref.semantic === "clothing") {
      return input.outfitLabel ? ref.label.toLowerCase().includes(input.outfitLabel.toLowerCase()) : false;
    }
    if (ref.semantic === "additional_character") return true;
    if (input.pose === "rear" || input.pose === "fullBody") {
      return ref.semantic === "body" || posePattern.test(ref.label);
    }
    if (ref.semantic === "face" || ref.semantic === "expression") return posePattern.test(ref.label) || /neutraal|neutral|rust/i.test(ref.label);
    return posePattern.test(ref.label);
  });
  const prepared = input.preparedImageUrl?.trim() ?? "";
  return {
    sceneImages,
    viduImageToVideo: prepared ? [prepared] : [],
    viduReferenceToVideo: "disabled",
    promptOnlyUrlsAreNotImageInputs: true,
  };
}
